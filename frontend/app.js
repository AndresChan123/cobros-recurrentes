(function () {
  'use strict';

  const cfg = window.APP_CONFIG || {};
  if (cfg.MODO_MANTENIMIENTO && !window.location.pathname.endsWith('mantenimiento.html')) {
    window.location.replace('mantenimiento.html');
    return;
  }

  const API_BASE = (cfg.API_BASE_URL || '').replace(/\/+$/, '');
  const CLAVE_TOKEN = 'cobros_pyme_jwt';
  const CLAVE_USUARIO = 'cobros_pyme_usuario';

  const estadoApp = {
    token: localStorage.getItem(CLAVE_TOKEN) || '',
    usuario: leerUsuarioLocal(),
    filtroCobro: 'todos',
    clientesCache: [],
    cobrosCache: []
  };

  function leerUsuarioLocal() {
    try {
      const crudo = localStorage.getItem(CLAVE_USUARIO);
      return crudo ? JSON.parse(crudo) : null;
    } catch (_e) {
      return null;
    }
  }

  function escaparHtml(valor) {
    return String(valor ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatoMoneda(monto) {
    const num = Number(monto || 0);
    return (
      '$' +
      num.toLocaleString('es-MX', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      })
    );
  }

  function obtenerHoyISO() {
    const partes = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'America/Merida',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit'
    }).formatToParts(new Date());
    const mapa = {};
    partes.forEach((p) => {
      mapa[p.type] = p.value;
    });
    return `${mapa.year}-${mapa.month}-${mapa.day}`;
  }

  let temporizadorAviso = null;
  function mostrarNotificacion(mensaje, tipo = 'info') {
    const caja = document.getElementById('notificacion');
    caja.textContent = mensaje;
    caja.className = `notificacion ${tipo}`;
    clearTimeout(temporizadorAviso);
    temporizadorAviso = setTimeout(() => {
      caja.classList.add('oculto');
    }, 4500);
  }

  async function peticionApi(ruta, opciones = {}) {
    const cabeceras = Object.assign(
      { 'Content-Type': 'application/json' },
      opciones.headers || {}
    );
    if (estadoApp.token) {
      cabeceras.Authorization = `Bearer ${estadoApp.token}`;
    }

    const respuesta = await fetch(`${API_BASE}${ruta}`, {
      ...opciones,
      headers: cabeceras
    });

    if (respuesta.status === 401 && !ruta.includes('/api/auth/login')) {
      cerrarSesion(false);
      mostrarNotificacion('Su sesión expiró. Inicie sesión nuevamente.', 'error');
      throw new Error('Sesión expirada');
    }

    const datos = await respuesta.json().catch(() => ({}));
    if (!respuesta.ok) {
      const detalle =
        Array.isArray(datos.detalles) && datos.detalles.length > 0
          ? datos.detalles.map((d) => d.mensaje).join(' ')
          : datos.error || 'No fue posible completar la operación.';
      throw new Error(detalle);
    }
    return datos;
  }

  async function descargarArchivo(ruta, nombrePorDefecto) {
    try {
      const respuesta = await fetch(`${API_BASE}${ruta}`, {
        headers: { Authorization: `Bearer ${estadoApp.token}` }
      });
      if (!respuesta.ok) {
        throw new Error('No se pudo generar el archivo de exportación.');
      }
      const blob = await respuesta.blob();
      const disp = respuesta.headers.get('Content-Disposition') || '';
      const coincidencia = disp.match(/filename="([^"]+)"/);
      const nombreArchivo = coincidencia ? coincidencia[1] : nombrePorDefecto;

      const urlObjeto = URL.createObjectURL(blob);
      const enlace = document.createElement('a');
      enlace.href = urlObjeto;
      enlace.download = nombreArchivo;
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      URL.revokeObjectURL(urlObjeto);
      mostrarNotificacion(`Archivo ${nombreArchivo} descargado.`, 'exito');
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  }

  // --- AUTENTICACIÓN Y NAVEGACIÓN ---

  function actualizarInterfazSesion() {
    const vistaLogin = document.getElementById('vista-login');
    const vistaApp = document.getElementById('vista-app');

    if (estadoApp.token && estadoApp.usuario) {
      vistaLogin.classList.add('oculto');
      vistaApp.classList.remove('oculto');

      document.getElementById('header-negocio').textContent =
        estadoApp.usuario.nombre_negocio || 'Mi Negocio Local';
      document.getElementById('header-usuario-nombre').textContent = estadoApp.usuario.nombre;
      document.getElementById('header-usuario-rol').textContent =
        estadoApp.usuario.rol === 'dueno' ? 'Dueño' : 'Encargado';
      document.getElementById('header-fecha').textContent = obtenerHoyISO();

      const inputInicio = document.getElementById('plan-fecha-inicio');
      if (!inputInicio.value) {
        inputInicio.value = obtenerHoyISO();
      }
    } else {
      vistaApp.classList.add('oculto');
      vistaLogin.classList.remove('oculto');
    }
  }

  function cerrarSesion(notificar = true) {
    estadoApp.token = '';
    estadoApp.usuario = null;
    localStorage.removeItem(CLAVE_TOKEN);
    localStorage.removeItem(CLAVE_USUARIO);
    actualizarInterfazSesion();
    if (notificar) {
      mostrarNotificacion('Sesión cerrada correctamente.', 'info');
    }
  }

  function cambiarVista(idSeccion) {
    document.querySelectorAll('.vista-seccion').forEach((sec) => {
      sec.classList.toggle('oculto', sec.id !== idSeccion);
    });
    document.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.classList.toggle('activo', btn.dataset.vista === idSeccion);
    });

    if (idSeccion === 'seccion-cobros') {
      cargarPanelCobros();
    } else if (idSeccion === 'seccion-clientes') {
      cargarClientes();
    } else if (idSeccion === 'seccion-planes') {
      cargarClientes().then(cargarPlanes);
    } else if (idSeccion === 'seccion-recordatorios') {
      cargarPlantillasYBitacora();
    } else if (idSeccion === 'seccion-reportes') {
      cargarReporteCartera();
    }
  }

  // --- 1. PANEL DE COBROS E HISTORIAL ---

  async function cargarPanelCobros() {
    const q = document.getElementById('buscar-cobros').value.trim();
    const params = new URLSearchParams({ estado: estadoApp.filtroCobro });
    if (q) params.set('q', q);

    try {
      const [resCobros, resHistorial] = await Promise.all([
        peticionApi(`/api/cobros?${params.toString()}`),
        peticionApi('/api/cobros/historial')
      ]);

      estadoApp.cobrosCache = resCobros.cobros || [];
      document.getElementById('header-fecha').textContent = resCobros.fecha_corte;

      const r = resCobros.resumen;
      document.getElementById('metrica-vencidos-monto').textContent = formatoMoneda(r.monto_vencido);
      document.getElementById('metrica-vencidos-conteo').textContent = r.vencidos;
      document.getElementById('metrica-pendientes-monto').textContent = formatoMoneda(r.monto_pendiente);
      document.getElementById('metrica-pendientes-conteo').textContent = r.pendientes;
      document.getElementById('metrica-pagados-monto').textContent = formatoMoneda(r.monto_pagado);
      document.getElementById('metrica-pagados-conteo').textContent = r.pagados;

      renderizarTablaCobros(estadoApp.cobrosCache);
      renderizarTablaHistorial(resHistorial.historial || []);
    } catch (err) {
      if (err.message !== 'Sesión expirada') {
        mostrarNotificacion(err.message, 'error');
      }
    }
  }

  function renderizarTablaCobros(cobros) {
    const tbody = document.getElementById('tabla-cobros-body');
    if (cobros.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="fila-vacia">No hay cobros que coincidan con el filtro seleccionado.</td></tr>';
      return;
    }

    tbody.innerHTML = cobros
      .map((c) => {
        const textoAtraso =
          c.estado === 'vencido' && c.dias_atraso > 0
            ? `<div class="texto-secundario" style="color:#842029; font-weight:600;">${c.dias_atraso} día(s) de atraso</div>`
            : '';

        let botonesAccion = '<span class="texto-secundario">Liquidado</span>';
        if (c.estado !== 'pagado') {
          const btnWa = c.enlace_whatsapp
            ? `<a href="${escaparHtml(c.enlace_whatsapp)}" target="_blank" rel="noopener noreferrer" class="btn btn-whatsapp btn-chico">WhatsApp</a>`
            : '';
          botonesAccion = `
            <div class="acciones-fila">
              <button type="button" class="btn btn-primario btn-chico" data-accion="pagar" data-id="${c.id}">Registrar pago</button>
              <button type="button" class="btn btn-secundario btn-chico" data-accion="recordar" data-id="${c.id}">Correo</button>
              ${btnWa}
            </div>
          `;
        }

        return `
          <tr>
            <td>
              <strong>${escaparHtml(c.cliente_nombre)}</strong>
              <div class="texto-secundario">${escaparHtml(c.cliente_telefono)}</div>
            </td>
            <td>
              ${escaparHtml(c.concepto)}
              <div class="texto-secundario">${escaparHtml(c.frecuencia)}</div>
            </td>
            <td>
              ${escaparHtml(c.fecha_vencimiento)}
              ${textoAtraso}
            </td>
            <td><strong>${formatoMoneda(c.monto)}</strong></td>
            <td><span class="insignia estado-${escaparHtml(c.estado)}">${escaparHtml(c.estado)}</span></td>
            <td>${botonesAccion}</td>
          </tr>
        `;
      })
      .join('');
  }

  function renderizarTablaHistorial(historial) {
    const tbody = document.getElementById('tabla-historial-body');
    if (historial.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="fila-vacia">Todavía no hay pagos registrados en el historial.</td></tr>';
      return;
    }

    tbody.innerHTML = historial
      .slice(0, 15)
      .map((h) => {
        const fechaLegible = h.fecha_pago
          ? new Date(h.fecha_pago).toLocaleString('es-MX', { timeZone: 'America/Merida' })
          : h.fecha_vencimiento;
        return `
          <tr>
            <td>${escaparHtml(fechaLegible)}</td>
            <td><strong>${escaparHtml(h.cliente_nombre)}</strong></td>
            <td>${escaparHtml(h.concepto)}</td>
            <td>${escaparHtml(h.metodo_pago || 'efectivo')}</td>
            <td>${escaparHtml(h.referencia || '—')}</td>
            <td><strong>${formatoMoneda(h.monto)}</strong></td>
          </tr>
        `;
      })
      .join('');
  }

  function abrirModalPago(cobroId) {
    const cobro = estadoApp.cobrosCache.find((x) => x.id === Number(cobroId));
    if (!cobro) return;

    document.getElementById('pago-cobro-id').value = cobro.id;
    document.getElementById('pago-metodo').value = 'efectivo';
    document.getElementById('pago-referencia').value = '';
    document.getElementById('pago-notas').value = '';
    document.getElementById('resumen-modal-pago').textContent =
      `${cobro.cliente_nombre} · ${cobro.concepto} · ${formatoMoneda(cobro.monto)} MXN (vencimiento ${cobro.fecha_vencimiento})`;

    document.getElementById('modal-pago').classList.remove('oculto');
  }

  async function enviarRecordatorioIndividual(cobroId) {
    try {
      const res = await peticionApi(`/api/recordatorios/${cobroId}/enviar`, {
        method: 'POST'
      });
      mostrarNotificacion(res.mensaje, 'exito');
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  }

  // --- 2. CLIENTES ---

  async function cargarClientes() {
    const q = document.getElementById('buscar-clientes').value.trim();
    const ruta = q ? `/api/clientes?q=${encodeURIComponent(q)}` : '/api/clientes';
    try {
      const datos = await peticionApi(ruta);
      estadoApp.clientesCache = datos.clientes || [];
      renderizarTablaClientes(estadoApp.clientesCache);
      actualizarSelectorClientes(estadoApp.clientesCache);
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  }

  function renderizarTablaClientes(clientes) {
    const tbody = document.getElementById('tabla-clientes-body');
    if (clientes.length === 0) {
      tbody.innerHTML =
        '<tr><td colspan="6" class="fila-vacia">No se encontraron clientes registrados.</td></tr>';
      return;
    }

    tbody.innerHTML = clientes
      .map(
        (c) => `
        <tr>
          <td><strong>${escaparHtml(c.nombre)}</strong></td>
          <td>${escaparHtml(c.telefono)}</td>
          <td>${escaparHtml(c.correo || '—')}</td>
          <td>${escaparHtml(c.notas || '—')}</td>
          <td>${c.total_planes}</td>
          <td>
            <div class="acciones-fila">
              <button type="button" class="btn btn-secundario btn-chico" data-accion="editar-cliente" data-id="${c.id}">Editar</button>
              <button type="button" class="btn btn-peligro btn-chico" data-accion="baja-cliente" data-id="${c.id}">Baja</button>
            </div>
          </td>
        </tr>
      `
      )
      .join('');
  }

  function actualizarSelectorClientes(clientes) {
    const select = document.getElementById('plan-cliente');
    const valorActual = select.value;
    select.innerHTML =
      '<option value="">Seleccione un cliente...</option>' +
      clientes
        .map((c) => `<option value="${c.id}">${escaparHtml(c.nombre)} (${escaparHtml(c.telefono)})</option>`)
        .join('');
    if (valorActual) {
      select.value = valorActual;
    }
  }

  function prepararEdicionCliente(id) {
    const cliente = estadoApp.clientesCache.find((c) => c.id === Number(id));
    if (!cliente) return;

    document.getElementById('cliente-id-edicion').value = cliente.id;
    document.getElementById('cliente-nombre').value = cliente.nombre;
    document.getElementById('cliente-telefono').value = cliente.telefono;
    document.getElementById('cliente-correo').value = cliente.correo || '';
    document.getElementById('cliente-notas').value = cliente.notas || '';
    document.getElementById('titulo-form-cliente').textContent = 'Editar cliente';
    document.getElementById('btn-guardar-cliente').textContent = 'Actualizar cambios';
    document.getElementById('btn-cancelar-cliente').classList.remove('oculto');
  }

  function limpiarFormularioCliente() {
    document.getElementById('form-cliente').reset();
    document.getElementById('cliente-id-edicion').value = '';
    document.getElementById('cliente-privacidad').checked = true;
    document.getElementById('titulo-form-cliente').textContent = 'Nuevo cliente';
    document.getElementById('btn-guardar-cliente').textContent = 'Guardar cliente';
    document.getElementById('btn-cancelar-cliente').classList.add('oculto');
  }

  // --- 3. PLANES DE COBRO ---

  async function cargarPlanes() {
    try {
      const datos = await peticionApi('/api/planes');
      const planes = datos.planes || [];
      const tbody = document.getElementById('tabla-planes-body');
      if (planes.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="6" class="fila-vacia">Aún no se han asignado planes de cobro.</td></tr>';
        return;
      }

      tbody.innerHTML = planes
        .map(
          (p) => `
          <tr>
            <td><strong>${escaparHtml(p.cliente_nombre)}</strong></td>
            <td>${escaparHtml(p.concepto)}</td>
            <td><strong>${formatoMoneda(p.monto)}</strong></td>
            <td>${escaparHtml(p.frecuencia)}</td>
            <td>${escaparHtml(p.fecha_inicio)}</td>
            <td><strong>${escaparHtml(p.siguiente_cobro)}</strong></td>
          </tr>
        `
        )
        .join('');
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  }

  // --- 4. RECORDATORIOS Y PLANTILLAS ---

  async function cargarPlantillasYBitacora() {
    try {
      const [resPlantillas, resBitacora] = await Promise.all([
        peticionApi('/api/recordatorios/plantillas'),
        peticionApi('/api/recordatorios/bitacora')
      ]);

      const contenedor = document.getElementById('contenedor-plantillas');
      contenedor.innerHTML = (resPlantillas.plantillas || [])
        .map(
          (pl) => `
          <form class="form-plantilla" data-codigo="${escaparHtml(pl.codigo)}" style="border:1px solid #dce1e7; border-radius:10px; padding:1rem;">
            <h4 style="margin-bottom:0.65rem;">${escaparHtml(pl.nombre)}</h4>
            <div class="campo-form">
              <label>Asunto del correo electrónico</label>
              <input type="text" name="asunto_correo" value="${escaparHtml(pl.asunto_correo)}" required />
            </div>
            <div class="campo-form">
              <label>Cuerpo del correo electrónico</label>
              <textarea name="cuerpo_correo" rows="5" required>${escaparHtml(pl.cuerpo_correo)}</textarea>
            </div>
            <div class="campo-form">
              <label>Mensaje prellenado para WhatsApp (enlace wa.me)</label>
              <textarea name="mensaje_whatsapp" rows="3" required>${escaparHtml(pl.mensaje_whatsapp)}</textarea>
            </div>
            <button type="submit" class="btn btn-primario btn-chico">Guardar plantilla</button>
          </form>
        `
        )
        .join('');

      const tbody = document.getElementById('tabla-bitacora-body');
      const bitacora = resBitacora.bitacora || [];
      if (bitacora.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="6" class="fila-vacia">Aún no se han ejecutado envíos automáticos o manuales.</td></tr>';
      } else {
        tbody.innerHTML = bitacora
          .map(
            (b) => `
            <tr>
              <td>${escaparHtml(b.fecha_envio)}</td>
              <td><strong>${escaparHtml(b.cliente_nombre)}</strong></td>
              <td>${escaparHtml(b.concepto)}</td>
              <td>${b.tipo === 'pago_vencido' ? 'Pago vencido' : 'Aviso previo'}</td>
              <td>${escaparHtml(b.destinatario)}</td>
              <td><span class="insignia ${b.estado_envio === 'error' ? 'estado-vencido' : 'estado-pagado'}">${escaparHtml(b.estado_envio)}</span></td>
            </tr>
          `
          )
          .join('');
      }
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  }

  // --- 5. REPORTE DE CARTERA VENCIDA ---

  async function cargarReporteCartera() {
    try {
      const rep = await peticionApi('/api/reportes/cartera-vencida');
      document.getElementById('rep-total-adeudado').textContent = formatoMoneda(
        rep.resumen.total_adeudado
      );
      document.getElementById('rep-total-cobros').textContent = rep.resumen.total_cobros_vencidos;
      document.getElementById('rep-clientes-adeudo').textContent = rep.resumen.clientes_con_adeudo;
      document.getElementById('rep-promedio-dias').textContent = rep.resumen.promedio_dias_atraso;
      document.getElementById('rep-fecha-corte').textContent = rep.fecha_corte;

      const tbody = document.getElementById('tabla-cartera-body');
      if (!rep.deudores || rep.deudores.length === 0) {
        tbody.innerHTML =
          '<tr><td colspan="7" class="fila-vacia">Excelente: no existen clientes con cartera vencida a la fecha de corte.</td></tr>';
        return;
      }

      tbody.innerHTML = rep.deudores
        .map(
          (d) => `
          <tr>
            <td>#${d.pago_id}</td>
            <td><strong>${escaparHtml(d.cliente_nombre)}</strong></td>
            <td>${escaparHtml(d.cliente_telefono)}</td>
            <td>${escaparHtml(d.concepto)} (${escaparHtml(d.frecuencia)})</td>
            <td>${escaparHtml(d.fecha_vencimiento)}</td>
            <td><span class="insignia estado-vencido">${d.dias_atraso} días</span></td>
            <td><strong>${formatoMoneda(d.monto)}</strong></td>
          </tr>
        `
        )
        .join('');
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  }

  // --- ENLACE DE EVENTOS DEL DOM ---

  document.getElementById('form-login').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const correo = document.getElementById('login-correo').value.trim();
    const password = document.getElementById('login-password').value;
    const btn = document.getElementById('btn-entrar');

    btn.disabled = true;
    btn.textContent = 'Verificando...';
    try {
      const datos = await peticionApi('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ correo, password })
      });
      estadoApp.token = datos.token;
      estadoApp.usuario = datos.usuario;
      localStorage.setItem(CLAVE_TOKEN, datos.token);
      localStorage.setItem(CLAVE_USUARIO, JSON.stringify(datos.usuario));

      document.getElementById('login-password').value = '';
      actualizarInterfazSesion();
      cambiarVista('seccion-cobros');
      mostrarNotificacion(`Bienvenido, ${datos.usuario.nombre}.`, 'exito');
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    } finally {
      btn.disabled = false;
      btn.textContent = 'Iniciar sesión';
    }
  });

  document.getElementById('btn-cerrar-sesion').addEventListener('click', () => {
    cerrarSesion(true);
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => cambiarVista(btn.dataset.vista));
  });

  document.querySelectorAll('.filtro-estado-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      estadoApp.filtroCobro = btn.dataset.estado;
      document.querySelectorAll('.filtro-estado-btn').forEach((b) => {
        b.classList.toggle('activo', b === btn);
      });
      cargarPanelCobros();
    });
  });

  document.getElementById('buscar-cobros').addEventListener('input', () => {
    cargarPanelCobros();
  });

  document.getElementById('btn-refrescar-cobros').addEventListener('click', () => {
    cargarPanelCobros();
  });

  document.getElementById('tabla-cobros-body').addEventListener('click', (ev) => {
    const boton = ev.target.closest('button[data-accion]');
    if (!boton) return;
    const { accion, id } = boton.dataset;
    if (accion === 'pagar') {
      abrirModalPago(id);
    } else if (accion === 'recordar') {
      enviarRecordatorioIndividual(id);
    }
  });

  document.getElementById('form-registrar-pago').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const id = document.getElementById('pago-cobro-id').value;
    const metodo_pago = document.getElementById('pago-metodo').value;
    const referencia = document.getElementById('pago-referencia').value;
    const notas_pago = document.getElementById('pago-notas').value;

    try {
      const res = await peticionApi(`/api/cobros/${id}/pagar`, {
        method: 'POST',
        body: JSON.stringify({ metodo_pago, referencia, notas_pago })
      });
      document.getElementById('modal-pago').classList.add('oculto');
      mostrarNotificacion(res.mensaje, 'exito');
      cargarPanelCobros();
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  });

  document.getElementById('btn-cerrar-modal-pago').addEventListener('click', () => {
    document.getElementById('modal-pago').classList.add('oculto');
  });
  document.getElementById('btn-cancelar-modal-pago').addEventListener('click', () => {
    document.getElementById('modal-pago').classList.add('oculto');
  });

  // Eventos Clientes
  document.getElementById('form-cliente').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const idEdicion = document.getElementById('cliente-id-edicion').value;
    const payload = {
      nombre: document.getElementById('cliente-nombre').value,
      telefono: document.getElementById('cliente-telefono').value,
      correo: document.getElementById('cliente-correo').value,
      notas: document.getElementById('cliente-notas').value,
      aviso_privacidad_aceptado: document.getElementById('cliente-privacidad').checked
    };

    try {
      if (idEdicion) {
        const res = await peticionApi(`/api/clientes/${idEdicion}`, {
          method: 'PUT',
          body: JSON.stringify(payload)
        });
        mostrarNotificacion(res.mensaje, 'exito');
      } else {
        const res = await peticionApi('/api/clientes', {
          method: 'POST',
          body: JSON.stringify(payload)
        });
        mostrarNotificacion(res.mensaje, 'exito');
      }
      limpiarFormularioCliente();
      cargarClientes();
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  });

  document.getElementById('btn-cancelar-cliente').addEventListener('click', limpiarFormularioCliente);
  document.getElementById('buscar-clientes').addEventListener('input', cargarClientes);

  document.getElementById('tabla-clientes-body').addEventListener('click', async (ev) => {
    const boton = ev.target.closest('button[data-accion]');
    if (!boton) return;
    const { accion, id } = boton.dataset;
    if (accion === 'editar-cliente') {
      prepararEdicionCliente(id);
    } else if (accion === 'baja-cliente') {
      if (!window.confirm('¿Desea dar de baja a este cliente y pausar sus planes activos?')) {
        return;
      }
      try {
        const res = await peticionApi(`/api/clientes/${id}`, { method: 'DELETE' });
        mostrarNotificacion(res.mensaje, 'info');
        cargarClientes();
      } catch (err) {
        mostrarNotificacion(err.message, 'error');
      }
    }
  });

  // Eventos Planes
  document.getElementById('form-plan').addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const payload = {
      cliente_id: Number(document.getElementById('plan-cliente').value),
      concepto: document.getElementById('plan-concepto').value,
      monto: Number(document.getElementById('plan-monto').value),
      frecuencia: document.getElementById('plan-frecuencia').value,
      fecha_inicio: document.getElementById('plan-fecha-inicio').value,
      dias_recordatorio_previo: Number(document.getElementById('plan-dias-previos').value || 3)
    };

    try {
      const res = await peticionApi('/api/planes', {
        method: 'POST',
        body: JSON.stringify(payload)
      });
      mostrarNotificacion(
        `${res.mensaje} Siguiente cobro: ${res.plan.siguiente_cobro}.`,
        'exito'
      );
      document.getElementById('form-plan').reset();
      document.getElementById('plan-fecha-inicio').value = obtenerHoyISO();
      document.getElementById('plan-dias-previos').value = 3;
      cargarPlanes();
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  });

  // Eventos Recordatorios y Plantillas
  document.getElementById('btn-ejecutar-recordatorios').addEventListener('click', async () => {
    try {
      const res = await peticionApi('/api/recordatorios/ejecutar', { method: 'POST' });
      const r = res.resultado;
      mostrarNotificacion(
        `Revisión completada (${r.fecha}): ${r.previos_enviados} aviso(s) previo(s) y ${r.vencidos_enviados} aviso(s) de vencido.`,
        'exito'
      );
      cargarPlantillasYBitacora();
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  });

  document.getElementById('contenedor-plantillas').addEventListener('submit', async (ev) => {
    const form = ev.target.closest('.form-plantilla');
    if (!form) return;
    ev.preventDefault();
    const codigo = form.dataset.codigo;
    const payload = {
      asunto_correo: form.elements.asunto_correo.value,
      cuerpo_correo: form.elements.cuerpo_correo.value,
      mensaje_whatsapp: form.elements.mensaje_whatsapp.value
    };
    try {
      const res = await peticionApi(`/api/recordatorios/plantillas/${codigo}`, {
        method: 'PUT',
        body: JSON.stringify(payload)
      });
      mostrarNotificacion(res.mensaje, 'exito');
    } catch (err) {
      mostrarNotificacion(err.message, 'error');
    }
  });

  // Eventos Exportación Cartera
  document.getElementById('btn-exportar-excel').addEventListener('click', () => {
    descargarArchivo('/api/reportes/cartera-vencida/excel', 'cartera_vencida.xlsx');
  });
  document.getElementById('btn-exportar-pdf').addEventListener('click', () => {
    descargarArchivo('/api/reportes/cartera-vencida/pdf', 'cartera_vencida.pdf');
  });

  // Modal Aviso de Privacidad
  const abrirPrivacidad = () =>
    document.getElementById('modal-privacidad').classList.remove('oculto');
  document.getElementById('btn-abrir-privacidad').addEventListener('click', abrirPrivacidad);
  document.getElementById('btn-footer-privacidad').addEventListener('click', abrirPrivacidad);
  document.getElementById('btn-cerrar-privacidad').addEventListener('click', () => {
    document.getElementById('modal-privacidad').classList.add('oculto');
  });

  // Arranque inicial
  actualizarInterfazSesion();
  if (estadoApp.token && estadoApp.usuario) {
    cargarPanelCobros();
  }
})();
