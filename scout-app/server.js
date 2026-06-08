require('dotenv').config();
const express = require('express');
const path = require('path');
const Anthropic = require('@anthropic-ai/sdk');
const { scrapeAmazon, fetchMercadoLibre } = require('./scraper');
const { analyzeOpportunity } = require('./analyzer');
const { saveScan, getHistory, deleteScan, getStats } = require('./database');

const app = express();
const PORT = process.env.PORT || 3000;
const client = new Anthropic();

app.use(express.json({ limit: '10mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// ── POST /api/identify ──────────────────────────────────────────────────────
app.post('/api/identify', async (req, res) => {
  const { imageBase64, mimeType = 'image/jpeg' } = req.body;
  if (!imageBase64) return res.status(400).json({ error: 'imageBase64 requerido' });

  try {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 600,
      messages: [
        {
          role: 'user',
          content: [
            {
              type: 'image',
              source: { type: 'base64', media_type: mimeType, data: imageBase64 },
            },
            {
              type: 'text',
              text: `Analiza este producto y responde ÚNICAMENTE con JSON válido (sin markdown):
{
  "nombre": "<nombre comercial completo del producto>",
  "marca": "<marca>",
  "modelo": "<modelo o referencia si es visible>",
  "categoria": "<categoría general del producto>",
  "codigoBarras": "<código de barras si es visible, o null>",
  "palabrasClave": ["<término 1>", "<término 2>", "<término 3>"]
}
Las palabrasClave deben ser útiles para buscar el producto en Amazon MX y Mercado Libre.`,
            },
          ],
        },
      ],
    });

    const text = response.content[0].text.trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Respuesta inválida de Claude');
    const producto = JSON.parse(jsonMatch[0]);
    res.json(producto);
  } catch (err) {
    console.error('[/api/identify]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/prices ────────────────────────────────────────────────────────
app.post('/api/prices', async (req, res) => {
  const { query, categoria } = req.body;
  if (!query) return res.status(400).json({ error: 'query requerido' });

  try {
    const [amazonResults, mlResults] = await Promise.allSettled([
      scrapeAmazon(query),
      fetchMercadoLibre(query),
    ]);

    const amazonData = amazonResults.status === 'fulfilled' ? amazonResults.value : [];
    const mlData = mlResults.status === 'fulfilled' ? mlResults.value : [];

    const captchaError = amazonResults.status === 'rejected' && amazonResults.reason?.code === 'CAPTCHA'
      ? amazonResults.reason.message
      : null;

    res.json({
      amazon: amazonData,
      mercadolibre: mlData,
      captchaWarning: captchaError,
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    console.error('[/api/prices]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/analyze ───────────────────────────────────────────────────────
app.post('/api/analyze', async (req, res) => {
  const { producto, precioRetail, preciosAmazon = [], preciosML = [], unidades = 1 } = req.body;
  if (!producto || !precioRetail) {
    return res.status(400).json({ error: 'producto y precioRetail son requeridos' });
  }

  try {
    const analysis = await analyzeOpportunity({ producto, precioRetail, preciosAmazon, preciosML, unidades });
    res.json(analysis);
  } catch (err) {
    console.error('[/api/analyze]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── POST /api/scan/history ──────────────────────────────────────────────────
app.post('/api/scan/history', (req, res) => {
  const { scan } = req.body;
  if (!scan) return res.status(400).json({ error: 'scan requerido' });
  try {
    const id = saveScan(scan);
    res.json({ id, success: true });
  } catch (err) {
    console.error('[POST /api/scan/history]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── GET /api/scan/history ───────────────────────────────────────────────────
app.get('/api/scan/history', (req, res) => {
  try {
    const history = getHistory(50);
    const stats = getStats();
    res.json({ history, stats });
  } catch (err) {
    console.error('[GET /api/scan/history]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── DELETE /api/scan/history/:id ────────────────────────────────────────────
app.delete('/api/scan/history/:id', (req, res) => {
  try {
    const deleted = deleteScan(parseInt(req.params.id, 10));
    if (!deleted) return res.status(404).json({ error: 'Scan no encontrado' });
    res.json({ success: true });
  } catch (err) {
    console.error('[DELETE /api/scan/history]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ── SPA fallback ─────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🟢 SCOUT corriendo en http://0.0.0.0:${PORT}`);
  console.log(`   Abre en tu celular: http://<IP_LOCAL>:${PORT}\n`);
});
