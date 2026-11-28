-- =============================================================================
-- Datos ficticios de demostración (seed.sql) - v1.0.0
-- ADVERTENCIA: Usar únicamente en entornos de desarrollo y staging.
-- Contraseña de demostración para ambos usuarios: DemoCobros2026!
-- Hash bcrypt (costo 10) generado para 'DemoCobros2026!'
-- =============================================================================

-- 1. Usuarios de demostración (dueño y encargado)
INSERT INTO usuarios (nombre, correo, password_hash, rol, nombre_negocio)
VALUES
    ('Carlos Pech Madera', 'admin@gimnasio-demo.local', '$2a$10$6KjfvHp/KlLtOkfAcRYVrOmZInz.FvSft2Yr.0QbNs7HeSVDtTiiO', 'dueno', 'Centro Deportivo Kukulcán (Demo)'),
    ('Mariana Balam Tuz', 'encargada@gimnasio-demo.local', '$2a$10$6KjfvHp/KlLtOkfAcRYVrOmZInz.FvSft2Yr.0QbNs7HeSVDtTiiO', 'encargado', 'Centro Deportivo Kukulcán (Demo)')
ON CONFLICT (correo) DO NOTHING;

-- 2. Clientes ficticios representativos de pymes locales (gimnasio, idiomas, purificadora, renta)
INSERT INTO clientes (usuario_id, nombre, telefono, correo, notas, aviso_privacidad_aceptado)
VALUES
    (1, 'Roberto Canul Ek', '529991000101', 'roberto.canul@ejemplo-ficticio.local', 'Membresía matutina de gimnasio. Prefiere aviso por correo.', TRUE),
    (1, 'Lucía May Cetina', '529991000102', 'lucia.may@ejemplo-ficticio.local', 'Curso sabatino de inglés nivel B1.', TRUE),
    (1, 'Purificadora Agua Clara del Sur (Jorge Hau)', '529991000103', 'jorge.hau@ejemplo-ficticio.local', 'Entrega semanal de 15 garrafones en comedor económico.', TRUE),
    (1, 'Artesanías Yucatecas (Sofía Novelo)', '529991000104', 'sofia.novelo@ejemplo-ficticio.local', 'Renta mensual del Local #3 en plaza comercial.', TRUE),
    (1, 'Fernando Couoh Poot', '529991000105', 'fernando.couoh@ejemplo-ficticio.local', 'Entrenamiento funcional quincenal.', TRUE),
    (1, 'Gabriela Tzuc Chí', '529991000106', 'gabriela.tzuc@ejemplo-ficticio.local', 'Clases de francés vespertino.', TRUE);

-- 3. Planes de cobro recurrente por cliente
INSERT INTO planes (cliente_id, concepto, monto, frecuencia, fecha_inicio, siguiente_cobro, dias_recordatorio_previo)
VALUES
    (1, 'Membresía Mensual Gimnasio', 650.00, 'mensual', CURRENT_DATE - INTERVAL '28 days', CURRENT_DATE + INTERVAL '2 days', 3),
    (2, 'Colegiatura Mensual Inglés B1', 950.00, 'mensual', CURRENT_DATE - INTERVAL '40 days', CURRENT_DATE - INTERVAL '10 days', 3),
    (3, 'Dotación Semanal 15 Garrafones', 375.00, 'semanal', CURRENT_DATE - INTERVAL '12 days', CURRENT_DATE - INTERVAL '5 days', 2),
    (4, 'Renta Local Comercial #3', 4800.00, 'mensual', CURRENT_DATE - INTERVAL '45 days', CURRENT_DATE - INTERVAL '15 days', 5),
    (5, 'Plan Quincenal Funcional', 420.00, 'quincenal', CURRENT_DATE - INTERVAL '7 days', CURRENT_DATE + INTERVAL '8 days', 3),
    (6, 'Mensualidad Francés Básico', 890.00, 'mensual', CURRENT_DATE - INTERVAL '30 days', CURRENT_DATE + INTERVAL '30 days', 3);

-- 4. Cobros programados e historial de pagos (pendientes, vencidos y pagados)
INSERT INTO pagos (plan_id, cliente_id, periodo_etiqueta, monto, fecha_vencimiento, estado, fecha_pago, metodo_pago, referencia, notas_pago, registrado_por)
VALUES
    -- Cobro próximo a vencer (pendiente, ideal para probar recordatorio previo)
    (1, 1, 'Ciclo actual', 650.00, CURRENT_DATE + INTERVAL '2 days', 'pendiente', NULL, NULL, NULL, '', NULL),
    -- Cobros vencidos (para cartera vencida y aviso de pago vencido)
    (2, 2, 'Mensualidad vencida', 950.00, CURRENT_DATE - INTERVAL '10 days', 'vencido', NULL, NULL, NULL, '', NULL),
    (3, 3, 'Semana atrasada', 375.00, CURRENT_DATE - INTERVAL '5 days', 'vencido', NULL, NULL, NULL, '', NULL),
    (4, 4, 'Renta atrasada', 4800.00, CURRENT_DATE - INTERVAL '15 days', 'vencido', NULL, NULL, NULL, '', NULL),
    -- Cobro pendiente futuro con margen amplio
    (5, 5, 'Quincena en curso', 420.00, CURRENT_DATE + INTERVAL '8 days', 'pendiente', NULL, NULL, NULL, '', NULL),
    -- Pagos históricos ya liquidados + siguiente ciclo pendiente
    (6, 6, 'Mes anterior liquidado', 890.00, CURRENT_DATE, 'pagado', CURRENT_TIMESTAMP - INTERVAL '1 day', 'transferencia', 'SPEI-DEMO-9081', 'Pago puntual recibido', 1),
    (6, 6, 'Siguiente mensualidad', 890.00, CURRENT_DATE + INTERVAL '30 days', 'pendiente', NULL, NULL, NULL, '', NULL),
    (1, 1, 'Mes inicial liquidado', 650.00, CURRENT_DATE - INTERVAL '28 days', 'pagado', CURRENT_TIMESTAMP - INTERVAL '28 days', 'efectivo', 'REC-001', 'Inscripción y primer mes', 1);

-- 5. Plantillas de mensaje editables (variables soportadas: {{cliente}}, {{negocio}}, {{concepto}}, {{monto}}, {{fecha_vencimiento}}, {{dias_atraso}})
INSERT INTO plantillas_mensaje (codigo, nombre, asunto_correo, cuerpo_correo, mensaje_whatsapp)
VALUES
    (
        'previo_vencimiento',
        'Recordatorio previo al vencimiento',
        'Recordatorio de próximo pago - {{negocio}}',
        'Hola {{cliente}},\n\nTe recordamos amablemente que tu pago de "{{concepto}}" por ${{monto}} MXN en {{negocio}} vence el día {{fecha_vencimiento}}.\n\nSi ya realizaste tu pago, por favor haz caso omiso de este mensaje.\n\nGracias por tu preferencia.',
        'Hola {{cliente}}, te saludamos de *{{negocio}}*. Te recordamos que tu pago de *{{concepto}}* por *${{monto}} MXN* vence el *{{fecha_vencimiento}}*. ¡Gracias!'
    ),
    (
        'pago_vencido',
        'Aviso de pago vencido',
        'Aviso importante: pago vencido de {{concepto}} - {{negocio}}',
        'Hola {{cliente}},\n\nNotamos que tu pago correspondiente a "{{concepto}}" por ${{monto}} MXN con fecha límite {{fecha_vencimiento}} presenta {{dias_atraso}} día(s) de atraso.\n\nTe invitamos a ponerte al corriente en {{negocio}} para conservar activo tu servicio.\n\nQuedamos atentos a cualquier duda.',
        'Hola {{cliente}}, te escribimos de *{{negocio}}*. Tu pago de *{{concepto}}* por *${{monto}} MXN* venció el *{{fecha_vencimiento}}* ({{dias_atraso}} días de atraso). ¿Nos ayudas a confirmar cuándo pasas a liquidarlo? ¡Gracias!'
    )
ON CONFLICT (codigo) DO NOTHING;
