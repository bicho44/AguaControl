# Directivas de Desarrollo — AguaControl

Este documento define las reglas obligatorias para cualquier desarrollo o asistencia de IA en este repositorio.
Para el diseño estructural completo y el roadmap v3, leer primero [ARCHITECTURE.md](./ARCHITECTURE.md).

## 1. Reglas de oro
1. **Respetar el alcance pedido:** no agregar features no solicitadas, no cambiar esquemas de Firestore sin avisar ni inventar abstracciones innecesarias.
2. **Pensar el sistema de forma integral:** antes de crear una función, hook, modal, helper o componente, verificar si ya existe uno reutilizable. Prohibido duplicar lógica.
3. **No romper producción:** todo trabajo de refactorización v3 ocurre en la rama `v3-optimizacion`.
4. **Honestidad técnica:** si un cambio requiere modificar `firestore.rules`, migración de datos o variables de entorno, indicarlo explícitamente antes de aplicarlo.

## 2. Convenciones actuales y de migración
- **Estado y Firebase:** no llamar a `useDataStore()` en nuevos componentes de forma suelta ni crear nuevos listeners `onSnapshot` duplicados. El objetivo es un único Provider por dominio.
- **Plugins:** el core no importa nada de `plugins/*`. Todo plugin nuevo o modificado debe respetar una única fuente de configuración (`pluginsConfig[pluginId]`) y deshabilitarse por defecto.
- **UI y Estilos:**
  - Los nuevos componentes y vistas migradas deben usar **CSS nativo modular** (`*.module.css` + tokens CSS) y HTML semántico/accesible, evitando agregar nuevas clases de Tailwind.
  - Soporte obligatorio de Dark Mode.
  - **PROHIBIDO** `window.alert`, `window.confirm` y `window.prompt`. Usar modales reutilizables (`components/Modal.tsx`).
  - Usar `lucide-react` para nuevos íconos (no agregar nuevos SVGs inline repetidos).
- **Mobile-first:** priorizar usabilidad en teléfono en vistas de vendedores/repartidores (`min-height: 44px` en botones/inputs, `inputMode` correcto, tarjetas responsivas).
- **Seguridad:** nunca exponer API keys privadas (Gemini, AFIP/ARCA) en variables `VITE_*` ni en el código cliente.

## 3. Lógica de negocio crítica
- **Planilla Diaria:** es la verdad operativa del día (`Stock Teórico = Carga Inicial + Recargas - Ventas`), auditando tanto llenos como envases vacíos.
- **Mapas y Geolocalización:** edición aislada en `MapPickerModal`; actualizar `lat`, `lng` y `direccion` juntos.
- **Facturación y PDF:** mantener descarga local confiable antes de abrir acciones externas.
- **Operación real flexible:** no agregar validaciones bloqueantes que impidan la operación diaria sin confirmación explícita (ej. permitir ajustes manuales controlados cuando corresponda).

## 4. Verificación antes de commit/PR
Ejecutar y verificar que pasen:
- `npm run lint` (`tsc --noEmit`)
- `npm test` (`vitest run`)
- `npm run build` (`vite build`)