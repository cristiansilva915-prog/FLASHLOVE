const { chromium } = require('playwright');

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36';

function randomDelay(min = 1500, max = 3000) {
  return new Promise(r => setTimeout(r, Math.floor(Math.random() * (max - min)) + min));
}

async function scrapeAmazon(query) {
  let browser;
  try {
    browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });
    const context = await browser.newContext({
      userAgent: MOBILE_UA,
      locale: 'es-MX',
      extraHTTPHeaders: {
        'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8',
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      },
      viewport: { width: 390, height: 844 },
    });

    const page = await context.newPage();
    const url = `https://www.amazon.com.mx/s?k=${encodeURIComponent(query)}&ref=sr_pg_1`;

    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 15000 });
    await randomDelay();

    const title = await page.title();
    if (title.toLowerCase().includes('robot check') || title.toLowerCase().includes('captcha')) {
      throw { code: 'CAPTCHA', message: 'Amazon bloqueó el request. Intenta de nuevo en unos minutos.' };
    }

    const results = await page.evaluate(() => {
      const items = [];
      document.querySelectorAll('[data-asin][data-component-type="s-search-result"]').forEach(el => {
        const asin = el.getAttribute('data-asin');
        if (!asin) return;

        const titleEl = el.querySelector('h2 a span');
        const priceWholeEl = el.querySelector('.a-price-whole');
        const priceFracEl = el.querySelector('.a-price-fraction');
        const strikePriceEl = el.querySelector('.a-price.a-text-price .a-offscreen');
        const ratingEl = el.querySelector('.a-icon-alt');
        const reviewsEl = el.querySelector('.a-size-base.s-underline-text');
        const linkEl = el.querySelector('h2 a');

        const whole = priceWholeEl ? priceWholeEl.textContent.replace(/,/g, '').trim() : '';
        const frac = priceFracEl ? priceFracEl.textContent.trim() : '00';
        const price = whole ? parseFloat(`${whole}.${frac}`) : null;

        const strikeRaw = strikePriceEl ? strikePriceEl.textContent.replace(/[^0-9.]/g, '') : null;
        const strikePrice = strikeRaw ? parseFloat(strikeRaw) : null;

        const ratingText = ratingEl ? ratingEl.textContent : '';
        const rating = ratingText ? parseFloat(ratingText.split(' ')[0]) : null;

        const reviewsText = reviewsEl ? reviewsEl.textContent.replace(/,/g, '').trim() : '0';
        const reviews = parseInt(reviewsText, 10) || 0;

        const href = linkEl ? linkEl.getAttribute('href') : '';
        const fullUrl = href ? `https://www.amazon.com.mx${href.split('?')[0]}` : null;

        if (asin && price) {
          items.push({ asin, titulo: titleEl ? titleEl.textContent.trim() : '', precio: price, precioTachado: strikePrice, rating, reviews, url: fullUrl });
        }
      });
      return items.slice(0, 3);
    });

    return results;
  } catch (err) {
    if (err.code === 'CAPTCHA') throw err;
    console.error('[Amazon scraper error]', err.message);
    return [];
  } finally {
    if (browser) await browser.close().catch(() => {});
  }
}

async function fetchMercadoLibre(query) {
  try {
    const url = `https://api.mercadolibre.com/sites/MLM/search?q=${encodeURIComponent(query)}&limit=5`;
    const res = await fetch(url, {
      headers: { 'Accept-Language': 'es-MX', Accept: 'application/json' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`ML API status ${res.status}`);
    const data = await res.json();

    return (data.results || []).slice(0, 5).map(item => ({
      id: item.id,
      titulo: item.title,
      precio: item.price,
      precioOriginal: item.original_price || null,
      condicion: item.condition,
      vendidos: item.sold_quantity || null,
      permalink: item.permalink,
      thumbnail: item.thumbnail,
      envioGratis: item.shipping?.free_shipping || false,
    }));
  } catch (err) {
    console.error('[ML fetch error]', err.message);
    return [];
  }
}

module.exports = { scrapeAmazon, fetchMercadoLibre };
