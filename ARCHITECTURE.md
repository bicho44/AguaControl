# Arquitectura — AguaControl (v3 Roadmap)

Este documento es la **fuente de verdad** de la arquitectura, convenciones y límites del sistema.
Cualquier cambio, refactor, nuevo módulo o plugin debe respetar estas definiciones.

## 1. Estrategia de ramas y entornos
- `main`: producción en Vercel. **Nunca** se modifica directamente durante la migración v3.
- `v3-optimizacion`: rama de trabajo para la refactorización incremental. Cada push genera una URL de **Preview** aislada en Vercel.
- Mientras se comparta el mismo proyecto de Firebase en pruebas:
  - Cambios de frontend (estado, UI, CSS, routing, lazy loading) deben ser 100% retrocompatibles.
  - Cambios de `firestore.rules` o esquema de documentos deben probarse primero en un entorno de staging o emulador.

## 2. Stack objetivo
- **Core:** React 18+, TypeScript (migrando gradualmente a `strict: true`), Vite.
- **Datos y Auth:** Firebase (Auth + Firestore con `persistentLocalCache`).
- **Estilos:** Migración progresiva desde Tailwind CDN hacia **CSS nativo unificado** (`tokens.css` con Custom Properties + dark/light theme + `@layer` + CSS Modules `*.module.css`).
- **HTML:** semántico y accesible (`<main>`, `<nav>`, `<header>`, `<section>`, labels asociados, `aria-*`, `inputMode`, `autoComplete`).
- **Íconos:** un único estándar (`lucide-react`).
- **Routing:** URLs propias para cada área (`/dashboard`, `/remitos`, `/remitos/nuevo`, `/clientes/:id`, `/plugins/:pluginId`, etc.) + rewrite SPA en `vercel.json`.
- **Testing:** Vitest + Testing Library.
- **CI:** GitHub Actions (`.github/workflows/ci.yml`) ejecutando `lint`, `test` y `build`.

## 3. Estructura objetivo (`src/`)
```text
src/
├── core/
│   ├── auth/            # AuthProvider, roles, permisos, empresaId (tenant)
│   ├── db/              # Cliente Firestore, persistencia offline, helpers (cleanPayload, batch)
│   ├── plugins/         # PluginManager, registry lazy y contratos estrictos
│   ├── router/          # Rutas reales con URL y guardas por rol/plugin
│   └── config/          # Configuración unificada de empresa
├── shared/
│   ├── ui/              # Design System en CSS puro (tokens.css + componentes reutilizables)
│   └── utils/           # formatCurrency, formatDate, csv, pdf, sanitize, confirm
├── features/            # Módulos del core (hooks, services, views, types propios)
│   ├── dashboard/
│   ├── clientes/
│   ├── remitos/
│   ├── stock/
│   ├── caja/
│   ├── facturacion/
│   └── usuarios/
└── plugins/             # Módulos opcionales 100% aislados (lazy + store propio)
    ├── notes/
    ├── soplado/
    ├── proveedores/
    └── afip-arca/       # Futuro: vía actionSlots + backend serverless
```

## 4. Principios innegociables

### A. Una sola fuente de verdad
- **Store:** prohibido abrir múltiples `onSnapshot` duplicados por componente. Los datos se consumen desde **Providers por dominio** filtrados por rol y (cuando aplique) paginados o acotados por fecha.
- **Utilidades compartidas:** formateo de moneda/números, exportación CSV, generación PDF y sanitización de payloads viven en un único lugar compartido.
- **Modales:** prohibido `window.alert`, `window.confirm` o `window.prompt`. Usar siempre el sistema de modales/confirmación de la app.

### B. Sistema de Plugins estrictamente desacoplado
- El **core nunca importa** archivos internos de `plugins/*`.
- **Única fuente de activación/configuración:** `empresa.pluginsConfig[pluginId] = { enabled: boolean, ... }`. Default siempre `false` (opt-in explícito).
- **Carga lazy real:** si un plugin está desactivado o el rol del usuario no tiene permiso, no se carga ni su JS ni sus listeners de Firestore.
- **Puntos de extensión (`slots`):** `navItems`, `dashboardWidgets`, `settingsPanel`, `cajaMovementsProvider`, `actionSlots` (ej. acciones en filas de facturas/remitos para AFIP/ARCA) y rutas propias (`/plugins/:pluginId/...`).

### C. Consistencia de datos y operaciones atómicas
- Stock, saldos y operaciones multi-documento deben usar `writeBatch`, `increment()` o `runTransaction()` — nunca calcular el nuevo stock únicamente desde el estado local en memoria.
- No almacenar archivos binarios / imágenes pesadas en Base64 dentro de documentos de Firestore; usar Storage.

### D. Preparación SaaS (Multi-tenant) y API
- El modelo de datos se diseña con `empresaId` (`tenantId`) para aislar cada empresa en el futuro SaaS.
- Secretos y API keys de servidor (Gemini OCR, certificados AFIP/ARCA) **nunca** se exponen en el bundle cliente; viven en funciones serverless (`/api/v1/...`).
- Diseño de API formal:
  - Repositorios/servicios tipados entre la UI y Firestore.
  - Endpoints HTTP versionados (`/api/v1/...`) protegidos con Firebase ID Token + validación con esquema.

### E. Mobile-first para operaciones en calle
- Las vistas de **vendedores internos / repartidores** se diseñan primero para móvil: navegación inferior (Bottom Nav), objetivos táctiles >= 44px, tarjetas en vez de tablas anchas, teclados numéricos (`inputMode`) y soporte offline (PWA + caché persistente).
