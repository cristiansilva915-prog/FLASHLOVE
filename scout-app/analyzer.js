const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic();

async function analyzeOpportunity({ producto, precioRetail, preciosAmazon, preciosML, unidades = 1 }) {
  const prompt = `Eres un experto en retail arbitrage para el mercado mexicano. Analiza si vale la pena comprar el siguiente producto en una tienda física para revenderlo en Amazon MX o Mercado Libre.

PRODUCTO IDENTIFICADO:
${JSON.stringify(producto, null, 2)}

PRECIO DE COMPRA EN TIENDA: $${precioRetail} MXN
UNIDADES A COMPRAR: ${unidades}
INVERSIÓN TOTAL: $${(precioRetail * unidades).toFixed(2)} MXN

PRECIOS EN AMAZON MX (resultados reales del scraping):
${preciosAmazon.length > 0 ? JSON.stringify(preciosAmazon, null, 2) : 'No se encontraron resultados (posible CAPTCHA o sin listings)'}

PRECIOS EN MERCADO LIBRE MX (resultados reales de la API):
${preciosML.length > 0 ? JSON.stringify(preciosML, null, 2) : 'No se encontraron resultados'}

REGLAS DE CÁLCULO (aplica estas exactamente):
- Comisión Amazon MX: 15% del precio de venta + $20 MXN tarifa de cierre por unidad
- Comisión Mercado Libre:
  * Categoría premium (electrónicos, cómputo, celulares): 17.5%
  * Categoría core (hogar, deportes, juguetes, ropa): 16.5%
  * Categoría clasificados (autos, inmuebles): 13%
  * Estima la categoría según el producto
- Envío promedio si no es FBA/Full: $90 MXN por venta
- El IVA ya está incluido en los precios de los marketplaces
- margenBruto = precioVenta - precioRetail
- margenNeto = margenBruto - comision - costoEnvio
- margenNetoPorcentaje = (margenNeto / precioVenta) * 100
- gananciaEstimadaTotal = margenNeto * unidades
- ROI = (gananciaEstimadaTotal / (precioRetail * unidades)) * 100

CRITERIOS DE SCORE (0-100):
- 0-44: EVITAR (margen neto < 15% o negativo, mucha competencia con precios agresivos)
- 45-69: INVESTIGAR (margen ok pero hay riesgos o incertidumbre)
- 70-100: COMPRAR (margen neto > 25%, buena demanda, competencia manejable)

Responde ÚNICAMENTE con un JSON válido (sin markdown, sin explicaciones fuera del JSON):
{
  "scoreOportunidad": <número 0-100>,
  "veredicto": "<COMPRAR|INVESTIGAR|EVITAR>",
  "amazon": {
    "precioVentaSugerido": <número MXN>,
    "margenBruto": <número MXN>,
    "comisionEstimada": <número MXN>,
    "costoEnvio": <número MXN>,
    "margenNeto": <número MXN>,
    "margenNetoPorcentaje": <número %>,
    "competencia": "<alta|media|baja>",
    "listingReferencia": "<URL del listing más relevante o 'Sin datos'>"
  },
  "mercadolibre": {
    "precioVentaSugerido": <número MXN>,
    "margenBruto": <número MXN>,
    "comisionEstimada": <número MXN>,
    "costoEnvio": <número MXN>,
    "margenNeto": <número MXN>,
    "margenNetoPorcentaje": <número %>,
    "competencia": "<alta|media|baja>",
    "categoriaIdeal": "<nombre de categoría ML>",
    "listingReferencia": "<URL del listing más relevante o 'Sin datos'>"
  },
  "plataformaRecomendada": "<Amazon MX|Mercado Libre|Ambas|Ninguna>",
  "razonPrincipal": "<1 oración directa explicando el veredicto>",
  "analisis": "<párrafo detallado del análisis de oportunidad>",
  "riesgos": ["<riesgo 1>", "<riesgo 2>", "<riesgo 3>"],
  "tipsVenta": ["<tip 1>", "<tip 2>", "<tip 3>"],
  "gananciaEstimadaTotal": <número MXN con las ${unidades} unidades>,
  "inversionTotal": <precioRetail * unidades>,
  "roi": <número %>
}`;

  async function callClaude() {
    const response = await client.messages.create({
      model: 'claude-sonnet-4-20250514',
      max_tokens: 1500,
      messages: [{ role: 'user', content: prompt }],
    });
    const text = response.content[0].text.trim();
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Claude no devolvió JSON válido');
    return JSON.parse(jsonMatch[0]);
  }

  try {
    return await callClaude();
  } catch (firstErr) {
    console.error('[Analyzer] Primer intento fallido, reintentando...', firstErr.message);
    await new Promise(r => setTimeout(r, 2000));
    return await callClaude();
  }
}

module.exports = { analyzeOpportunity };
