# Sistema Web Integral para Control de Asistencia e Información Institucional "Fe y Alegría 52"

Este proyecto es un sistema integral diseñado para gestionar la asistencia y la información institucional de la comunidad educativa "Fe y Alegría 52". Está enfocado en manejar diferentes roles y permisos, ofreciendo un panel de control personalizado para Administradores, Directores, Auxiliares, Docentes, Padres de Familia y Estudiantes.

## Arquitectura y Stack Tecnológico
Para garantizar modernidad, velocidad y escalabilidad, el proyecto utiliza el siguiente stack tecnológico:
- **Frontend:** React (con TypeScript para tipado estricto)
- **Empaquetador:** Vite
- **Estilos / Diseño:** Tailwind CSS (diseño responsivo de interfaces)

---

## Cronograma de Ejecución y Mejora del Sistema (Histórico Real y Proyecciones)

### Fase 1: Concepción e Iniciación del proyecto (Febrero)
**Solicitud para implementar proyecto (Levantamiento de Requerimientos):**
- **Fechas:** Febrero — Semana 1.
- **Detalle:** Identificación de la problemática y necesidad de un sistema web integral para el control de asistencia e información institucional("Fe y Alegría 52"). Se definieron los distintos actores y restricciones de acceso (Administrador, Director, Auxiliar, Docente, Padre de familia y Estudiante).

**Reunión de reconocimiento y Elección de Stack Tecnológico:**
- **Fechas:** Febrero — Semana 2.
- **Detalle:** Definición del esquema tecnológico a utilizar para garantizar modernidad, velocidad y escalabilidad: React (con TypeScript para tipado estricto), Vite (como empaquetador), y Tailwind CSS (para el diseño responsivo de las interfaces).

### Fase 2: Planificación y Desarrollo de Prototipos de Interfaz (Febrero - Marzo)
**Desarrollo de prototipo del Frontend (Maquetación inicial):**
- **Fechas:** Febrero — Semanas 3 y 4.
- **Detalle:** Construcción de los componentes base de UI (Layouts, menús laterales, cabeceras modulares). Creación de las vistas estáticas principales (LoginView, DirectorDashboard, TeacherDashboard, StudentDashboard, etc.) utilizando datos simulados (mock data) para la validación visual de los flujos de usuario.

**Implementación de navegación y control de estados (Autenticación mock):**
- **Fechas:** Marzo — Semanas 1 y 2.
- **Detalle:** Configuración del manejo del estado de sesión y protección de rutas. Desarrollo de la lógica para que el sistema reconozca al actor logueado y muestre únicamente el panel ("Dashboard") correspondiente a sus permisos.

### Fase 3: Refactorización y Arquitectura del Sistema (Marzo - Abril)
**Re-estructuración de Arquitectura (Separación Frontend/Backend):**
- **Fechas:** Marzo — Semanas 3 y 4.
- **Detalle:** Mejora crítica en la escalabilidad del código. Se dividió el ecosistema en `/src/frontend` y `/src/backend`. Aislamiento de la interfaz gráfica de la lógica de procesamiento.

**Implementación de Servicios Locales y Abstracción de Datos:**
- **Fechas:** Abril — Semanas 1 y 2.
- **Detalle:** Creación de los archivos de servicios (`services/dataService.ts`) para centralizar la obtención y guardado de datos. Planificación conceptual para la futura migración a una arquitectura de Base de Datos SQL/Relacional.

### Fase 4: Estabilización, Resolución de Bugs y Pruebas (Abril - Mayo)
**Solución de bugs de compilación y optimización profunda (Linter):**
- **Fechas:** Abril — Semanas 3 y 4.
- **Detalle:** Ejecución estricta de análisis estático del código (`npm run lint` / `tsc`). Resolución de bugs relacionados a importaciones dependientes, tipados faltantes (`/src/backend/types.ts`) y corrección de advertencias en componentes de React para evitar posibles caídas en el navegador de los usuarios.

**Realización de pruebas de Despliegue Local y Compilación Final:**
- **Fechas:** Mayo — Semanas 1 y 2.
- **Detalle:** Pruebas de empaquetado del sistema (`npm run build`), asegurando que todos los paneles, dependencias y lógicas se compilen exitosamente de manera local (listo para visualizarse en cualquier PC o servidor host).

---

## Proyección de Próximas Fases (Propuesta Estratégica)

### Fase 5: Migración a Base de Datos Relacional y Backend Definitivo (Mayo - Junio)
**Implementación de la Base de Datos y APIs:**
- **Fechas:** Mayo — Semanas 3 y 4.
- **Detalle:** Sustitución gradual de la abstracción de datos locales (mock data) por la conexión e integración con un entorno de base de datos SQL definitivo (ej. PostgreSQL).  Desarrollo y exposición de controladores finales y endpoints de la API robustos en el backend.

**Integración y Consumo Completo desde el Frontend:**
- **Fechas:** Junio — Semanas 1 y 2.
- **Detalle:** Actualización de todo el ecosistema de los "Dashboards" para consumir los nuevos endpoints definitivos, asegurando integridad, alta disponibilidad, encriptación en las peticiones y manejo correcto de estados de carga y error en la UI.

### Fase 6: Pruebas de Calidad (QA), Despliegue en Producción y Capacitación (Junio - Julio)
**QA Exhaustivo y Pruebas de Carga:**
- **Fechas:** Junio — Semanas 3 y 4.
- **Detalle:** Fricción de usuarios virtuales, análisis de vulnerabilidades de seguridad, y pruebas de concurrencia simulando escenarios con cientos de padres, profesores y estudiantes al mismo momento.

**Despliegue y Capacitación Inicial:**
- **Fechas:** Julio — Semanas 1 y 2.
- **Detalle:** Pase a entorno de producción 100% cloud. Generación de manuales técnicos y funcionales finalizados y primeros ciclos de capacitación para el personal institucional (Administradores y Directores).
