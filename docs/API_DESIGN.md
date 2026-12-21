# Diseño de API — AguaControl (`/api/v1`)

Este documento define el contrato estándar para el backend serverless (Vercel Functions / Cloud Run) que desacopla secretos, integraciones externas y el futuro acceso SaaS de la aplicación cliente.

## 1. Convenciones generales
- **Base URL:** `/api/v1`
- **Formato:** JSON (`Content-Type: application/json`)
- **Autenticación:** `Authorization: Bearer <FIREBASE_ID_TOKEN>`
  - El servidor verifica siempre la firma del token con Firebase Admin SDK (`verifyIdToken`).
  - Se extrae `uid`, `rol` y `empresaId` (tenant) desde Custom Claims o el documento de usuario. **Nunca** se confía en un `empresaId` enviado por el cliente sin verificar pertenencia.
- **Cliente frontend:** usar siempre [`apiFetch`](../src/core/api/client.ts) en lugar de `fetch()` suelto.

### Respuesta de error estándar
```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Descripción legible para mostrar al usuario",
    "details": {}
  }
}
```
Códigos HTTP consistentes:
- `400` (`VALIDATION_ERROR`) — payload inválido (validado con Zod)
- `401` (`UNAUTHENTICATED`) — token ausente/inválido
- `403` (`FORBIDDEN`) — rol o empresa sin permiso, o plugin deshabilitado
- `404` (`NOT_FOUND`) — recurso inexistente
- `429` (`RATE_LIMITED`) — límite excedido
- `502` / `503` (`UPSTREAM_ERROR`) — falla temporal de AFIP/ARCA o Gemini

---

## 2. Endpoints prioritarios (Integraciones y SaaS)

### Salud del servicio
- `GET /api/v1/health` (público) → `{ "status": "ok", "version": "2.9.0" }`

### Onboarding SaaS ("5-minute setup")
- `POST /api/v1/onboarding`
  - Crea una nueva empresa (`tenantId`), asigna al usuario como `Administrador` (Custom Claims), inicializa configuración base (`pluginsConfig` con todos en `false` por defecto) y opcionalmente siembra un catálogo inicial de distribuidora de agua.
  - No requiere copiar JSON de Firebase ni `.env` en el cliente.

### OCR de facturas de proveedor (reemplaza `VITE_GEMINI_API_KEY` en cliente)
- `POST /api/v1/ocr/factura`
  - Requiere rol autorizado + plugin `proveedores` habilitado.
  - Body: `{ "storagePath": "...", "mimeType": "image/jpeg" }` (o upload multipart).
  - La `GEMINI_API_KEY` vive **solo** en el servidor.
  - Devuelve JSON validado con esquema Zod (Structured Output).

### AFIP / ARCA (futuro plugin `afip-arca`)
- `GET /api/v1/afip/padron/:cuit`
  - Consulta padrón usando certificados/tokens del servidor (reemplaza `VITE_AFIP_API_URL` directo desde navegador).
- `POST /api/v1/afip/comprobantes`
  - Requiere rol autorizado + plugin `afip-arca` habilitado.
  - Body: `{ "facturaId": "...", "tipoComprobante": 11, "puntoVenta": 1 }`
  - Gestiona WSAA/WSFEv1 con certificado encriptado de la empresa y guarda `cae`, `caeVencimiento`, `numeroAfip` en Firestore desde Admin SDK.

---

## 3. Endpoints REST futuros (Acceso externo / Integraciones)
Todos aislados automáticamente por `empresaId` y paginados con `limit` + `cursor`:
- `GET /api/v1/clientes` | `POST /api/v1/clientes` | `GET /api/v1/clientes/:id` | `PATCH /api/v1/clientes/:id`
- `GET /api/v1/remitos` | `POST /api/v1/remitos` | `GET /api/v1/remitos/:id`
- `GET /api/v1/facturas` | `GET /api/v1/facturas/:id`
- `GET /api/v1/productos`
- `GET /api/v1/stock/resumen`

> **Nota sobre Vercel:** `vercel.json` ya excluye `/api/*` del rewrite SPA para que estas rutas convivan sin conflictos con el frontend React (`/remitos`, `/clientes`, etc.).
