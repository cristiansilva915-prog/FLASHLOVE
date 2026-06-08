# SCOUT — Arbitrage Scanner MX

PWA para retail arbitrage en el mercado mexicano. Escanea un producto en tienda con la cámara del celular y obtén en segundos si vale la pena comprarlo para revender en Amazon MX o Mercado Libre.

## Stack

- **Backend**: Node.js + Express
- **Frontend**: HTML/CSS/JS vanilla (PWA, single-file)
- **AI**: Claude Sonnet (Vision + análisis)
- **Scraping**: Playwright (Amazon MX)
- **Precios ML**: Mercado Libre API pública
- **Base de datos**: SQLite (historial local)

## Instalación

```bash
# 1. Instalar dependencias
npm install

# 2. Instalar Chromium para Playwright
npx playwright install chromium

# 3. Configurar variables de entorno
cp .env.example .env
# Edita .env y agrega tu ANTHROPIC_API_KEY

# 4. Iniciar el servidor
node server.js
```

## Uso en celular

Después de iniciar el servidor, abre el navegador en tu celular (misma red WiFi):

```
http://<IP_DE_TU_PC>:3000
```

Para encontrar tu IP local:
- **Mac/Linux**: `ifconfig | grep "inet "`
- **Windows**: `ipconfig`

Para instalar como PWA en iOS: Safari → Compartir → Agregar a pantalla de inicio  
Para instalar como PWA en Android: Chrome → menú ⋮ → Instalar app

## Endpoints API

| Método | Ruta | Descripción |
|--------|------|-------------|
| POST | `/api/identify` | Identifica producto por imagen (Claude Vision) |
| POST | `/api/prices` | Scraping Amazon + fetch ML en paralelo |
| POST | `/api/analyze` | Análisis completo de oportunidad (Claude) |
| POST | `/api/scan/history` | Guarda scan en historial |
| GET | `/api/scan/history` | Lista últimos 50 scans |
| DELETE | `/api/scan/history/:id` | Elimina un scan |

## Variables de entorno

```env
ANTHROPIC_API_KEY=sk-ant-...   # Requerida
PORT=3000                       # Opcional, default 3000
```

## Notas

- Amazon MX puede lanzar CAPTCHA. En ese caso, el análisis usa solo datos de Mercado Libre.
- El historial se almacena en `scout.db` (SQLite local, se crea automáticamente).
- Los icons en `public/icons/` son placeholders; reemplázalos con PNGs reales de 192×192 y 512×512.
