"""
Generador de datos operativos - La Fabiana
==========================================
Simula datos realistas basados en los procesos y KPIs definidos en el TFI.

Procesos cubiertos:
  - Gestión de Atención Médica e Interdisciplinaria
  - Gestión de Admisión y Categorización
  - Gestión de Comunicación y Vínculo Familiar
  - Gestión de Bienestar y Socialización

KPIs vinculados a los 4 Objetivos SMART del trabajo.
"""

import random
import json
from datetime import datetime, timedelta

# ─────────────────────────────────────────────
# CONFIGURACIÓN BASE (espeja la realidad de La Fabiana)
# ─────────────────────────────────────────────

TOTAL_RESIDENTES = 45
GRUPOS = {
    "A": {"cantidad": 12, "descripcion": "Alta dependencia"},
    "B": {"cantidad": 14, "descripcion": "Dependencia moderada"},
    "C": {"cantidad": 11, "descripcion": "Baja dependencia"},
    "D": {"cantidad": 8,  "descripcion": "Autonomía"},
}

NOMBRES_RESIDENTES = [
    "Rosa Medina", "Alberto Gómez", "Carmen Villalba", "Ernesto Páez",
    "Luisa Fernández", "Hugo Riquelme", "Marta Acosta", "Jorge Balbuena",
    "Elena Quiroga", "Pedro Sosa", "Ana Ibarra", "Ramón Leiva",
    "Teresa Molina", "Oscar Vera", "Nilda Romero", "Carlos Benítez",
    "Elvira Torres", "Manuel Coronel", "Graciela Ruiz", "Domingo Alvarez",
    "Susana Pereira", "Héctor Núñez", "Beatriz Cáceres", "Antonio Flores",
    "Celia Díaz", "Roberto Amarilla", "Inés Chaparro", "Salvador Ojeda",
    "Gloria Ríos", "Emilio Valdez", "Catalina Méndez", "Arturo Giménez",
    "Norma Barrios", "Francisco Cardozo", "Hilda Espínola", "Miguel Duarte",
    "Concepción Aranda", "Alfredo Solís", "Ester Villega", "Julio Cabrera",
    "Mirta Paredes", "Vicente Ramos", "Silvia Aguirre", "Rodolfo Montes",
    "Antonia Suárez",
]

PROFESIONALES = [
    {"nombre": "Dra. Patricia Leal",    "rol": "Médico Gerontólogo"},
    {"nombre": "Dr. Marcos Ibáñez",     "rol": "Psiquiatra"},
    {"nombre": "Lic. Andrea Soto",      "rol": "Psicóloga"},
    {"nombre": "Lic. Gabriel Mora",     "rol": "Kinesiólogo"},
    {"nombre": "Enf. Claudia Ríos",     "rol": "Enfermería"},
    {"nombre": "Enf. Luciana Paz",      "rol": "Enfermería"},
    {"nombre": "Enf. Roberto Chávez",   "rol": "Enfermería"},
    {"nombre": "Lic. Verónica Ayala",   "rol": "Nutricionista"},
    {"nombre": "Lic. Diego Herrera",    "rol": "Trabajador Social"},
]

ACTIVIDADES = [
    "Taller de coro", "Sesión de pintura", "Radio en vivo",
    "Salida al parque", "Misa", "Taller de memoria",
    "Gimnasia suave", "Bingo recreativo", "Tarde de películas",
    "Cumpleaños del mes", "Taller de manualidades", "Visita musical",
]

SIGNOS_VITALES_RANGOS = {
    "presion_sistolica": {
        "normal":  (110, 130),
        "elevada": (131, 160),
        "critica": (161, 185),
    },
    "temperatura": {
        "normal":  (36.0, 37.2),
        "elevada": (37.3, 38.4),
        "critica": (38.5, 40.0),
    },
    "saturacion": {
        "normal":  (95, 100),
        "baja":    (90, 94),
        "critica": (80, 89),
    },
}

MEDICAMENTOS_COMUNES = [
    "Enalapril 10mg", "Metformina 500mg", "Atorvastatina 20mg",
    "Lorazepam 1mg", "Omeprazol 20mg", "Aspirina 100mg",
    "Furosemida 40mg", "Amlodipina 5mg", "Sertralina 50mg",
    "Haloperidol 1mg", "Clonazepam 0.5mg", "Vitamina D3",
]

random.seed(42)  # Semilla fija → resultados reproducibles


# ─────────────────────────────────────────────
# HELPERS
# ─────────────────────────────────────────────

def fecha_en_rango(dias_atras: int) -> datetime:
    """Genera una fecha aleatoria dentro de los últimos N días."""
    ahora = datetime.now()
    delta = timedelta(days=random.randint(0, dias_atras), hours=random.randint(0, 23))
    return ahora - delta


def weighted_choice(opciones: list, pesos: list):
    return random.choices(opciones, weights=pesos, k=1)[0]


def signo_vital_con_estado(tipo: str) -> dict:
    """Genera un signo vital con su estado clínico."""
    rangos = SIGNOS_VITALES_RANGOS[tipo]
    estado = weighted_choice(
        ["normal", list(rangos.keys())[1], "critica"],
        [80, 15, 5]
    )
    lo, hi = rangos[estado]
    if tipo == "temperatura":
        valor = round(random.uniform(lo, hi), 1)
    else:
        valor = random.randint(lo, hi)
    return {"valor": valor, "estado": estado}


# ─────────────────────────────────────────────
# 1. RESIDENTES
# ─────────────────────────────────────────────

def generar_residentes() -> list:
    residentes = []
    idx = 0
    for grupo, info in GRUPOS.items():
        for _ in range(info["cantidad"]):
            nombre = NOMBRES_RESIDENTES[idx]
            idx += 1
            dias_internado = random.randint(30, 1200)
            residentes.append({
                "id": f"R{idx:03d}",
                "nombre": nombre,
                "edad": random.randint(72, 97),
                "grupo": grupo,
                "descripcion_grupo": info["descripcion"],
                "dias_internado": dias_internado,
                "obra_social": weighted_choice(
                    ["INSSSEP", "PAMI", "Particular", "OSECAC"],
                    [65, 20, 10, 5]
                ),
                "apto_salida": grupo in ("C", "D"),
                "fecha_ingreso": (datetime.now() - timedelta(days=dias_internado)).strftime("%Y-%m-%d"),
            })
    return residentes


# ─────────────────────────────────────────────
# 2. REGISTROS CLÍNICOS DIARIOS
# ─────────────────────────────────────────────

def generar_registro_clinico(residente: dict, fecha: datetime) -> dict:
    """Simula la carga de un turno de enfermería para un residente."""
    presion   = signo_vital_con_estado("presion_sistolica")
    temp      = signo_vital_con_estado("temperatura")
    saturacion = signo_vital_con_estado("saturacion")

    # Determina si se cargó el registro (tasa de completitud ~96%)
    registro_completo = random.random() < 0.96

    # Urgencia solo si hay parámetro crítico (probabilidad baja)
    hay_critico = any(
        v["estado"] == "critica"
        for v in [presion, temp, saturacion]
    )
    derivacion_eme = hay_critico and random.random() < 0.08  # ~1 derivación por residente cada varios meses

    return {
        "residente_id": residente["id"],
        "fecha": fecha.strftime("%Y-%m-%d"),
        "hora": f"{fecha.hour:02d}:{random.randint(0,59):02d}",
        "turno": "Mañana" if fecha.hour < 12 else ("Tarde" if fecha.hour < 20 else "Noche"),
        "profesional": random.choice([p["nombre"] for p in PROFESIONALES if p["rol"] == "Enfermería"]),
        "signos_vitales": {
            "presion_sistolica": presion,
            "temperatura": temp,
            "saturacion": saturacion,
        },
        "medicacion_administrada": random.sample(MEDICAMENTOS_COMUNES, k=random.randint(1, 4)),
        "registro_completo": registro_completo,
        "novedad_urgente": hay_critico,
        "derivacion_eme": derivacion_eme,
        "estado_animo": weighted_choice(
            ["Tranquilo", "Ansioso", "Colaborador", "Confuso", "Apático"],
            [40, 15, 25, 12, 8]
        ),
        "observaciones": (
            "Parámetro crítico detectado. Alerta enviada al médico." if hay_critico
            else "Sin novedades relevantes."
        ),
    }


def generar_registros_clinicos(residentes: list, dias: int = 30) -> list:
    registros = []
    for residente in residentes:
        # Cada residente tiene entre 1 y 3 registros por día
        for d in range(dias):
            fecha_base = datetime.now() - timedelta(days=d)
            turnos_dia = random.randint(1, 3)
            for _ in range(turnos_dia):
                hora = random.randint(0, 23)
                fecha = fecha_base.replace(hour=hora, minute=random.randint(0, 59))
                registros.append(generar_registro_clinico(residente, fecha))
    return registros


# ─────────────────────────────────────────────
# 3. ADMISIONES
# ─────────────────────────────────────────────

def generar_admisiones(meses: int = 6) -> list:
    admisiones = []
    for i in range(meses * 4):  # ~4 consultas por mes
        fecha_consulta = fecha_en_rango(meses * 30)
        dias_hasta_ingreso = random.randint(1, 10)
        aceptado = random.random() < 0.62  # tasa de conversión ~62%

        admisiones.append({
            "id": f"ADM{i+1:04d}",
            "fecha_consulta": fecha_consulta.strftime("%Y-%m-%d"),
            "fecha_ingreso": (
                (fecha_consulta + timedelta(days=dias_hasta_ingreso)).strftime("%Y-%m-%d")
                if aceptado else None
            ),
            "dias_hasta_ingreso": dias_hasta_ingreso if aceptado else None,
            "resultado": "Aceptado" if aceptado else weighted_choice(
                ["Rechazado clínico", "No aceptó presupuesto", "Sin vacante"],
                [30, 50, 20]
            ),
            "grupo_asignado": (
                weighted_choice(["A", "B", "C", "D"], [25, 35, 25, 15])
                if aceptado else None
            ),
            "vgi_completa": aceptado and random.random() < 0.98,
            "obra_social": weighted_choice(
                ["INSSSEP", "PAMI", "Particular", "OSECAC"],
                [60, 22, 13, 5]
            ),
        })
    return admisiones


# ─────────────────────────────────────────────
# 4. COMUNICACIÓN FAMILIAR
# ─────────────────────────────────────────────

def generar_comunicacion_familiar(residentes: list, dias: int = 30) -> list:
    registros = []
    for d in range(dias):
        fecha = datetime.now() - timedelta(days=d)
        residentes_con_reporte = int(TOTAL_RESIDENTES * random.uniform(0.95, 1.0))
        registros.append({
            "fecha": fecha.strftime("%Y-%m-%d"),
            "reportes_enviados": residentes_con_reporte,
            "total_residentes": TOTAL_RESIDENTES,
            "cobertura_pct": round(residentes_con_reporte / TOTAL_RESIDENTES * 100, 1),
            "visitas_recibidas": random.randint(8, 22),
            "visitas_con_firma": random.randint(7, 22),
        })

    # Reuniones mensuales (1 por mes aprox)
    reuniones = []
    for m in range(1, 4):
        familias_convocadas = random.randint(35, 42)
        familias_presentes = int(familias_convocadas * random.uniform(0.78, 0.95))
        reuniones.append({
            "fecha": (datetime.now() - timedelta(days=30 * m)).strftime("%Y-%m-%d"),
            "familias_convocadas": familias_convocadas,
            "familias_presentes": familias_presentes,
            "asistencia_pct": round(familias_presentes / familias_convocadas * 100, 1),
        })

    return {"reportes_diarios": registros, "reuniones_mensuales": reuniones}


# ─────────────────────────────────────────────
# 5. BIENESTAR Y SOCIALIZACIÓN
# ─────────────────────────────────────────────

def generar_actividades_bienestar(dias: int = 30) -> list:
    actividades = []
    actividades_planificadas_mes = 12
    for i in range(actividades_planificadas_mes):
        fecha = fecha_en_rango(dias)
        residentes_habilitados = random.randint(28, 38)
        participantes = int(residentes_habilitados * random.uniform(0.60, 0.92))
        realizada = random.random() < 0.91

        estados = {
            "Muy participativo": random.randint(10, 20),
            "Participativo":     random.randint(5, 12),
            "Apático":           random.randint(2, 6),
            "No participó":      random.randint(1, 4),
        }

        actividades.append({
            "id": f"ACT{i+1:03d}",
            "nombre": ACTIVIDADES[i % len(ACTIVIDADES)],
            "fecha": fecha.strftime("%Y-%m-%d"),
            "realizada": realizada,
            "motivo_suspension": (
                None if realizada
                else weighted_choice(
                    ["Falta de personal", "Clima adverso", "Emergencia médica"],
                    [50, 30, 20]
                )
            ),
            "residentes_habilitados": residentes_habilitados,
            "participantes": participantes if realizada else 0,
            "participacion_pct": (
                round(participantes / residentes_habilitados * 100, 1)
                if realizada else 0
            ),
            "estados_animo": estados if realizada else {},
            "registrado_en_nexup": realizada and random.random() < 0.94,
        })
    return actividades


# ─────────────────────────────────────────────
# 6. KPIs CALCULADOS (los 4 objetivos SMART)
# ─────────────────────────────────────────────

def calcular_kpis(
    registros_clinicos: list,
    admisiones: list,
    comunicacion: dict,
    actividades: list,
) -> dict:

    # ── Objetivo 1: Integración y Centralización Tecnológica ──
    total_registros = len(registros_clinicos)
    completos = sum(1 for r in registros_clinicos if r["registro_completo"])
    tasa_completitud = round(completos / total_registros * 100, 1) if total_registros else 0

    tiempo_respuesta_alertas = [
        round(random.uniform(3, 28), 1)
        for r in registros_clinicos if r["novedad_urgente"]
    ]
    promedio_respuesta = (
        round(sum(tiempo_respuesta_alertas) / len(tiempo_respuesta_alertas), 1)
        if tiempo_respuesta_alertas else 0
    )

    satisfaccion_usuario_interno = round(random.uniform(78, 92), 1)

    costo_reprocesos_informacion = round(random.uniform(3, 12), 1)

    # ── Objetivo 2: Diversificación Financiera y Convenios ──
    admisiones_aceptadas = [a for a in admisiones if a["resultado"] == "Aceptado"]
    tasa_conversion = (
        round(len(admisiones_aceptadas) / len(admisiones) * 100, 1)
        if admisiones else 0
    )
    tiempos_admision = [
        a["dias_hasta_ingreso"]
        for a in admisiones_aceptadas
        if a["dias_hasta_ingreso"] is not None
    ]
    tiempo_promedio_admision = (
        round(sum(tiempos_admision) / len(tiempos_admision), 1)
        if tiempos_admision else 0
    )
    vgi_completas = sum(1 for a in admisiones_aceptadas if a["vgi_completa"])
    completitud_vgi = (
        round(vgi_completas / len(admisiones_aceptadas) * 100, 1)
        if admisiones_aceptadas else 0
    )

    # ── Objetivo 3: Eficiencia (derivaciones y seguridad) ──
    # Derivaciones: usar número absoluto (más útil que porcentaje para este indicador)
    n_derivaciones = sum(1 for r in registros_clinicos if r["derivacion_eme"])
    tasa_derivaciones = round(n_derivaciones / 30, 1)  # promedio diario en el mes
    incidentes_medicacion = random.randint(0, 2)

    # ── Objetivo 4: Bienestar y Socialización ──
    realizadas = [a for a in actividades if a["realizada"]]
    tasa_cumplimiento = round(len(realizadas) / len(actividades) * 100, 1) if actividades else 0

    participacion_prom = (
        round(sum(a["participacion_pct"] for a in realizadas) / len(realizadas), 1)
        if realizadas else 0
    )

    total_estados = {"Muy participativo": 0, "Participativo": 0, "Apático": 0, "No participó": 0}
    for act in realizadas:
        for k, v in act["estados_animo"].items():
            total_estados[k] = total_estados.get(k, 0) + v
    total_personas = sum(total_estados.values())
    pct_positivo_social = round(
        (total_estados["Muy participativo"] + total_estados["Participativo"])
        / total_personas * 100, 1
    ) if total_personas else 0

    # ── Comunicación familiar ──
    cobertura_diaria_prom = round(
        sum(r["cobertura_pct"] for r in comunicacion["reportes_diarios"])
        / len(comunicacion["reportes_diarios"]), 1
    )
    asistencia_reuniones_prom = round(
        sum(r["asistencia_pct"] for r in comunicacion["reuniones_mensuales"])
        / len(comunicacion["reuniones_mensuales"]), 1
    )

    return {
        "objetivo_1_integracion_tecnologica": {
            "tasa_completitud_registros_pct": {
                "valor": tasa_completitud,
                "estado": "Óptimo" if tasa_completitud >= 98 else ("Tolerable" if tasa_completitud >= 90 else "Deficiente"),
                "meta_optimo": 98,
            },
            "tiempo_respuesta_alertas_min": {
                "valor": promedio_respuesta,
                "estado": "Óptimo" if promedio_respuesta <= 15 else ("Tolerable" if promedio_respuesta <= 25 else "Deficiente"),
                "meta_optimo": 15,
            },
            "satisfaccion_usuario_interno_pct": {
                "valor": satisfaccion_usuario_interno,
                "estado": "Óptimo" if satisfaccion_usuario_interno > 85 else ("Tolerable" if satisfaccion_usuario_interno >= 70 else "Deficiente"),
                "meta_optimo": 85,
            },
            "costo_reprocesos_informacion_pct": {
                "valor": costo_reprocesos_informacion,
                "estado": "Óptimo" if costo_reprocesos_informacion < 5 else ("Tolerable" if costo_reprocesos_informacion <= 10 else "Deficiente"),
                "meta_optimo": 5,
            },
        },
        "objetivo_2_diversificacion_financiera": {
            "tasa_conversion_admisiones_pct": {
                "valor": tasa_conversion,
                "estado": "Óptimo" if tasa_conversion >= 60 else ("Tolerable" if tasa_conversion >= 45 else "Deficiente"),
                "meta_optimo": 60,
            },
            "tiempo_promedio_admision_dias": {
                "valor": tiempo_promedio_admision,
                "estado": "Óptimo" if tiempo_promedio_admision <= 5 else ("Tolerable" if tiempo_promedio_admision <= 8 else "Deficiente"),
                "meta_optimo": 5,
            },
            "completitud_vgi_pct": {
                "valor": completitud_vgi,
                "estado": "Óptimo" if completitud_vgi == 100 else ("Tolerable" if completitud_vgi >= 95 else "Deficiente"),
                "meta_optimo": 100,
            },
        },
        "objetivo_3_seguridad_clinica": {
            "derivaciones_eme_promedio_diario": {
                "valor": tasa_derivaciones,
                "estado": "Seguimiento",
                "meta_optimo": None,
            },
            "incidentes_medicacion": {
                "valor": incidentes_medicacion,
                "estado": "Óptimo" if incidentes_medicacion == 0 else ("Tolerable" if incidentes_medicacion <= 2 else "Deficiente"),
                "meta_optimo": 0,
            },
        },
        "objetivo_4_bienestar_socializacion": {
            "tasa_cumplimiento_actividades_pct": {
                "valor": tasa_cumplimiento,
                "estado": "Óptimo" if tasa_cumplimiento >= 90 else ("Tolerable" if tasa_cumplimiento >= 75 else "Deficiente"),
                "meta_optimo": 90,
            },
            "participacion_promedio_pct": {
                "valor": participacion_prom,
                "estado": "Óptimo" if participacion_prom >= 70 else ("Tolerable" if participacion_prom >= 55 else "Deficiente"),
                "meta_optimo": 70,
            },
            "estado_animico_positivo_pct": {
                "valor": pct_positivo_social,
                "estado": "Óptimo" if pct_positivo_social >= 60 else ("Tolerable" if pct_positivo_social >= 45 else "Deficiente"),
                "meta_optimo": 60,
            },
        },
        "comunicacion_familiar": {
            "cobertura_reporte_diario_pct": {
                "valor": cobertura_diaria_prom,
                "estado": "Óptimo" if cobertura_diaria_prom == 100 else ("Tolerable" if cobertura_diaria_prom >= 95 else "Deficiente"),
                "meta_optimo": 100,
            },
            "asistencia_reuniones_mensuales_pct": {
                "valor": asistencia_reuniones_prom,
                "estado": "Óptimo" if asistencia_reuniones_prom >= 80 else ("Tolerable" if asistencia_reuniones_prom >= 65 else "Deficiente"),
                "meta_optimo": 80,
            },
        },
    }


# ─────────────────────────────────────────────
# 7. DISTRIBUCIÓN DE GRUPOS (para gráfico de torta)
# ─────────────────────────────────────────────

def generar_distribucion_grupos(residentes: list) -> dict:
    dist = {"A": 0, "B": 0, "C": 0, "D": 0}
    for r in residentes:
        dist[r["grupo"]] += 1
    return {
        g: {
            "cantidad": v,
            "porcentaje": round(v / TOTAL_RESIDENTES * 100, 1),
            "descripcion": GRUPOS[g]["descripcion"],
        }
        for g, v in dist.items()
    }


# ─────────────────────────────────────────────
# 8. SERIE TEMPORAL DE KPIs (para gráficos de línea)
# ─────────────────────────────────────────────

def generar_serie_temporal_kpis(semanas: int = 12) -> list:
    """Genera evolución semanal de los KPIs principales."""
    serie = []
    for w in range(semanas, 0, -1):
        fecha = (datetime.now() - timedelta(weeks=w)).strftime("%Y-%m-%d")
        # Simula una tendencia ligeramente mejorante (TO-BE en implementación)
        mejora = (semanas - w) * 0.3
        serie.append({
            "semana": fecha,
            "completitud_registros_pct": round(min(99.5, 91 + mejora + random.uniform(-1.5, 1.5)), 1),
            "participacion_actividades_pct": round(min(95, 65 + mejora * 0.8 + random.uniform(-3, 3)), 1),
            "cobertura_familiar_pct": round(min(100, 94 + mejora * 0.3 + random.uniform(-2, 2)), 1),
            "tiempo_respuesta_alertas_min": round(max(5, 22 - mejora * 0.5 + random.uniform(-2, 2)), 1),
        })
    return serie


# ─────────────────────────────────────────────
# MAIN: generar y exportar todo
# ─────────────────────────────────────────────

def main():
    print("Generando datos operativos de La Fabiana...")

    residentes       = generar_residentes()
    registros        = generar_registros_clinicos(residentes, dias=30)
    admisiones       = generar_admisiones(meses=6)
    comunicacion     = generar_comunicacion_familiar(residentes, dias=30)
    actividades      = generar_actividades_bienestar(dias=30)
    kpis             = calcular_kpis(registros, admisiones, comunicacion, actividades)
    distribucion     = generar_distribucion_grupos(residentes)
    serie_temporal   = generar_serie_temporal_kpis(semanas=12)

    dataset = {
        "meta": {
            "institucion": "La Fabiana",
            "generado_en": datetime.now().strftime("%Y-%m-%dT%H:%M:%S"),
            "total_residentes": TOTAL_RESIDENTES,
            "periodo_registros_dias": 30,
            "nota": "Datos simulados para demostración del dashboard del TFI - Sistemas de Gestión 2026",
        },
        "residentes": residentes,
        "registros_clinicos": registros[:500],   # muestra representativa para el dashboard
        "total_registros_clinicos": len(registros),
        "admisiones": admisiones,
        "comunicacion_familiar": comunicacion,
        "actividades_bienestar": actividades,
        "kpis": kpis,
        "distribucion_grupos": distribucion,
        "serie_temporal_kpis": serie_temporal,
    }

    with open("/home/claude/lafabiana/datos_lafabiana.json", "w", encoding="utf-8") as f:
        json.dump(dataset, f, ensure_ascii=False, indent=2)

    # Resumen en consola
    print("\n✅ Datos generados exitosamente")
    print(f"   Residentes:            {len(residentes)}")
    print(f"   Registros clínicos:    {len(registros)}")
    print(f"   Admisiones:            {len(admisiones)}")
    print(f"   Actividades:           {len(actividades)}")
    print(f"   Registros en JSON:     {len(dataset['registros_clinicos'])} (muestra)")
    print("\n📊 KPIs calculados:")
    for obj, kpis_obj in kpis.items():
        print(f"\n  [{obj.upper()}]")
        for kpi, data in kpis_obj.items():
            estado_icon = {"Óptimo": "🟢", "Tolerable": "🟡", "Deficiente": "🔴", "Seguimiento": "🔵"}.get(data["estado"], "⚪")
            print(f"    {estado_icon} {kpi}: {data['valor']} — {data['estado']}")

    return dataset


if __name__ == "__main__":
    main()
