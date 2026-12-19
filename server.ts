/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from 'express';
import path from 'path';
import fs from 'fs';

let mailTransporter: any = null;
let cachedSmtpSignature = '';

async function getMailTransporter() {
  const host = (process.env.SMTP_HOST || 'smtp.gmail.com').trim();
  const port = parseInt(process.env.SMTP_PORT || '465');
  const user = (process.env.SMTP_USER || '').trim();
  let pass = (process.env.SMTP_PASS || '').trim();

  if (host.toLowerCase().includes('gmail')) {
    pass = pass.replace(/\s+/g, '');
  }

  if (!user || !pass) {
    return null;
  }

  const sig = `${host}:${port}:${user}:${pass.length}`;
  if (!mailTransporter || cachedSmtpSignature !== sig) {
    const { default: nodemailer } = await import('nodemailer');
    mailTransporter = nodemailer.createTransport({
      host,
      port,
      secure: port === 465,
      auth: {
        user,
        pass
      }
    });
    cachedSmtpSignature = sig;
  }
  return mailTransporter;
}

let cachedAiClient: any = null;
async function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) return null;
  if (!cachedAiClient) {
    const { GoogleGenAI } = await import('@google/genai');
    cachedAiClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return cachedAiClient;
}

async function startServer() {
  if (fs.existsSync(path.join(process.cwd(), '.env'))) {
    try {
      const dotenv = await import('dotenv');
      dotenv.config({ quiet: true } as any);
    } catch {
      // ignore missing dotenv
    }
  }

  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '50mb' }));

  const serverStartedAt = new Date().toISOString();

  // API Endpoint: Health Check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', time: new Date().toISOString() });
  });

  // API Endpoint: Live App Build Version (uncached so online clients see new deploys immediately)
  app.get('/api/version', (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    const distVersionPath = path.join(process.cwd(), 'dist', 'version.json');
    try {
      if (fs.existsSync(distVersionPath)) {
        const parsed = JSON.parse(fs.readFileSync(distVersionPath, 'utf8'));
        return res.json({
          version: String(parsed.version || serverStartedAt),
          builtAt: String(parsed.builtAt || serverStartedAt)
        });
      }
    } catch {
      // fallback to boot version
    }

    return res.json({
      version: process.env.RENDER_GIT_COMMIT || serverStartedAt,
      builtAt: serverStartedAt
    });
  });

  // API Endpoint: Email Gateway Configuration Check
  app.get('/api/email-status', (req, res) => {
    const configured = Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
    res.json({
      configured,
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.SMTP_PORT || '465')
    });
  });

  // API Endpoint: Send email notification (real-time notification hub proxy)
  app.post('/api/send-email', async (req, res) => {
    const { senderEmail, recipientEmail, subject, body, language } = req.body;

    if (!recipientEmail || !subject || !body) {
      return res.status(400).json({
        success: false,
        error: language === 'SW' ? 'Tafadhali jaza barua pepe ya mteja, kichwa cha habari, na ujumbe.' : 'Please provide recipient email, subject and message body.'
      });
    }

    const transporter = await getMailTransporter();

    if (!transporter) {
      return res.status(503).json({
        success: false,
        code: 'SMTP_NOT_CONFIGURED',
        error:
          language === 'SW'
            ? 'SMTP ya seva haijasanidiwa (SMTP_USER na SMTP_PASS zinakosekana kwenye Secrets). Tumia "Open in Gmail" au weka SMTP_USER na Gmail App Password.'
            : 'Server SMTP is not configured (missing SMTP_USER and SMTP_PASS secrets). Use "Open in Gmail" or configure SMTP credentials in Secrets.'
      });
    }

    const escapeHtml = (str: string) =>
      String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');

    try {
      const senderName = req.body.senderName || 'Duka OS';
      const safeBody = escapeHtml(body);
      const safeSenderEmail = escapeHtml(senderEmail || process.env.SMTP_USER || '');
      const rawAttachments = Array.isArray(req.body.attachments) ? req.body.attachments : [];
      const mailAttachments = rawAttachments
        .filter(
          (att: any) =>
            att &&
            typeof att.filename === 'string' &&
            typeof att.contentBase64 === 'string' &&
            att.contentBase64.length > 0
        )
        .slice(0, 5)
        .map((att: any) => ({
          filename: String(att.filename).replace(/[\r\n"/\\]/g, '_'),
          content: Buffer.from(att.contentBase64, 'base64'),
          contentType: typeof att.mimeType === 'string' ? att.mimeType : 'application/pdf'
        }));

      await transporter.sendMail({
        from: `"${String(senderName).replace(/"/g, '')}" <${process.env.SMTP_USER}>`,
        to: recipientEmail,
        replyTo: senderEmail || process.env.SMTP_USER,
        subject: subject,
        text: body,
        attachments: mailAttachments,
        html: `<div style="font-family: sans-serif; font-size: 14px; line-height: 1.6; color: #333333; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eeeeee; border-radius: 12px; background-color: #ffffff;">
          <div style="text-align: center; border-bottom: 2px solid #6366f1; padding-bottom: 12px; margin-bottom: 20px;">
            <h2 style="color: #4f46e5; margin: 0; text-transform: uppercase; font-size: 18px; letter-spacing: 0.5px;">DUKA OS SECURE INVOICING</h2>
            <span style="font-size: 9px; font-family: monospace; color: #999; letter-spacing: 1px;">ELECTRONIC DOCUMENT DISPATCH NODE</span>
          </div>
          <p style="white-space: pre-wrap; margin-bottom: 24px;">${safeBody}</p>
          <div style="font-size: 11px; color: #999999; text-align: center; border-top: 1px solid #eeeeee; padding-top: 12px; margin-top: 24px;">
            Certified digitally. Replying will route directly to your merchant contact <strong>${safeSenderEmail}</strong>.
          </div>
        </div>`
      });

      console.log(`[SMTP DISPATCH SUCCESS] E-mailed document to ${recipientEmail}`);

      return res.json({
        success: true,
        messageId: `smtp-${Date.now()}`,
        timestamp: new Date().toISOString(),
        sentVia: senderEmail || process.env.SMTP_USER,
        carrier: 'SMTP Gateway Server'
      });
    } catch (err: any) {
      mailTransporter = null;
      cachedSmtpSignature = '';
      const rawMsg = String(err?.message || err || '');
      const isAppPasswordError =
        rawMsg.includes('534') ||
        rawMsg.includes('5.7.9') ||
        rawMsg.toLowerCase().includes('application-specific password');
      const isInvalidLogin = rawMsg.includes('535') || rawMsg.toLowerCase().includes('invalid login');

      if (isAppPasswordError) {
        console.warn('[SMTP AUTH NOTICE] Gmail requires a 16-character App Password in SMTP_PASS (534-5.7.9).');
        return res.status(401).json({
          success: false,
          code: 'GMAIL_APP_PASSWORD_REQUIRED',
          error:
            language === 'SW'
              ? 'Gmail imekataa password ya kawaida (534-5.7.9). Tafadhali weka Google App Password ya herufi 16 kwenye SMTP_PASS (myaccount.google.com/apppasswords) baada ya kuwasha 2-Step Verification, au tumia kitufe cha "Gmail" hapo pembeni.'
              : 'Gmail rejected regular login password (534-5.7.9). Please set a 16-character Google App Password in SMTP_PASS (myaccount.google.com/apppasswords with 2-Step Verification enabled), or use the "Gmail" button beside Send Email.'
        });
      }

      if (isInvalidLogin) {
        console.warn('[SMTP AUTH NOTICE] Invalid SMTP_USER or SMTP_PASS credentials.');
        return res.status(401).json({
          success: false,
          code: 'SMTP_INVALID_CREDENTIALS',
          error:
            language === 'SW'
              ? 'SMTP_USER au SMTP_PASS si sahihi. Hakikisha barua pepe na Gmail App Password ya herufi 16 zimeandikwa sawa kwenye Secrets.'
              : 'Invalid SMTP_USER or SMTP_PASS. Verify your email and 16-character Gmail App Password in Secrets.'
        });
      }

      console.warn('[SMTP DISPATCH ERROR]', rawMsg);
      return res.status(500).json({
        success: false,
        error: language === 'SW' ? `Mchakato wa SMTP umeshindwa: ${rawMsg}` : `SMTP transmission failed: ${rawMsg}`
      });
    }
  });

  // API Endpoint: AI Business Analytics & Forecasting Engine
  app.post('/api/analytics', async (req, res) => {
    const { products, transactions, invoices, businessName, language } = req.body;

    const ai = await getAiClient();
    if (!ai) {
      return res.status(503).json({
        error: language === 'SW' 
          ? 'Gemini API haijasanidiwa. Tafadhali weka ufunguo wa siri wa Gemini katika Mipangilio.' 
          : 'Gemini API is not configured. Please set the Gemini API key secret in settings.'
      });
    }

    // Construct highly context-specific instruction forcing strict zero-hallucination compliance
    const isSwahili = language === 'SW';
    const numProducts = products?.length || 0;
    const numTxns = transactions?.length || 0;
    const numInvoices = invoices?.length || 0;

    if (numProducts === 0 && numTxns === 0 && numInvoices === 0) {
      return res.json({
        recommendations: isSwahili 
          ? "### HAKUNA DATA INAYOPATIKANA\n\nTafadhali weka bidhaa na ufanye mauzo ili AI ianze kuchambua biashara yako." 
          : "### NO DATA AVAILABLE\n\nPlease add products and perform transactions before requesting AI Business advice."
      });
    }

    const systemPrompt = `You are the lead enterprise business intelligence expert inside "Smart Business ERP Pro Max".
You operate with a strict ZERO-HALLUCINATION rule.
You MUST only analyze the actual parameters in JSON provided by the user. Do not invent fake products, transactions, or fake numbers.
If there are no data trends for a topic, explicitly state that you need more transaction logs.

Response format: Must return structured Markdown.
Language of response: ${isSwahili ? 'Swahili (Kiswahili)' : 'English'}.
Choose your headings and terminology beautifully. Highlight specific products by name (include actual SKUs/Barcodes provided, do not make up SKUs).

Focus areas:
1. Sales Forecast: Trend based on transaction history (cash flows and POS receipts). Give exact calculations.
2. Low Stock & Overstock Alerts: Highlight products that are out of stock or have gone below their reorderLevel based on actual SKU logs.
3. Profit and Cash Flow Analysis: Identify which items perform best by absolute revenue.
4. Business Recommendation: Provide explainable, actionable recommendations WITH supporting numerical evidence. Reference specific actual products.`;

    const userPrompt = `Analyze this real business dataset from my business: "${businessName || 'Elite Enterprise'}"
  
Current Date: 2026-06-08

Products Database (${numProducts} records):
${JSON.stringify((products || []).map((p: any) => ({
  name: p.name,
  sku: p.sku,
  barcode: p.barcode,
  costPrice: p.costPrice,
  sellingPrice: p.sellingPrice,
  quantity: p.quantity,
  reorderLevel: p.reorderLevel,
  category: p.category
})))}

Recent Ledger Transactions (${numTxns} records):
${JSON.stringify((transactions || []).map((t: any) => ({
  type: t.type,
  amount: t.amount,
  categoryId: t.categoryId,
  date: t.date,
  branchId: t.branchId
})))}

Customer Invoices (${numInvoices} records):
${JSON.stringify((invoices || []).map((iv: any) => ({
  invoiceNumber: iv.invoiceNumber,
  status: iv.status,
  grandTotal: iv.grandTotal,
  amountPaid: iv.amountPaid,
  date: iv.invoiceDate
})))}`;

    try {
      const gResponse = await ai.models.generateContent({
        model: 'gemini-3.8-flash',
        contents: userPrompt,
        config: {
          systemInstruction: systemPrompt,
          temperature: 0.1, // very low temperature to prevent hallucination
        }
      });

      const responseText = gResponse.text || (isSwahili ? 'Mchakato wa AI haukutoa jibu lolote.' : 'AI generation returned empty response.');
      res.json({ recommendations: responseText });
    } catch (err: any) {
      console.error('Error contacting Gemini API:', err);
      res.status(500).json({
        error: isSwahili 
          ? `Hitilafu ya AI: ${err.message || 'Haikufanikiwa kupokea jibu'}` 
          : `AI Assistant Error: ${err.message || 'Failed to query model'}`
      });
    }
  });

  const distPath = path.join(process.cwd(), 'dist');
  const isProduction = process.env.NODE_ENV === 'production';

  let viteServer: any = null;

  // Integrate Vite for development mode, otherwise serve dist files in production
  if (!isProduction) {
    // Clear any stale dev/workbox service worker previously registered by browsers
    app.get(['/dev-sw.js', '/sw.js'], (_req, res) => {
      res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
      res.send(
        "self.addEventListener('install',()=>self.skipWaiting());" +
          "self.addEventListener('activate',e=>e.waitUntil((async()=>{const k=await caches.keys();await Promise.all(k.map(n=>caches.delete(n)));await self.registration.unregister();})()));"
      );
    });

    app.get('/manifest.json', (_req, res) => {
      res.json({
        id: '/',
        short_name: 'DUKA OS',
        name: 'DUKA OS - Enterprise ERP & Smart POS Suite',
        start_url: '/?source=pwa',
        scope: '/',
        display: 'standalone',
        background_color: '#ffffff',
        theme_color: '#2563eb',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png' }
        ]
      });
    });

    const vitePromise = import('vite')
      .then(({ createServer: createViteServer }) =>
        createViteServer({
          server: {
            middlewareMode: true,
            allowedHosts: true,
            hmr: false,
            ws: false,
            watch: null,
          },
          appType: 'spa',
        })
      )
      .then((vite) => {
        viteServer = vite;
        console.log('Dev: Mounted Vite middleware.');
        return vite;
      })
      .catch((err) => {
        console.error('Dev: Vite initialization failed:', err);
        throw err;
      });

    app.use(async (req, res, next) => {
      try {
        const vite = viteServer ?? (await vitePromise);
        return vite.middlewares(req, res, next);
      } catch (err) {
        return next(err);
      }
    });
  } else {
    app.use(
      express.static(distPath, {
        setHeaders: (res, filePath) => {
          const base = path.basename(filePath);
          if (
            base === 'index.html' ||
            base === 'sw.js' ||
            base === 'registerSW.js' ||
            base === 'manifest.json' ||
            base === 'version.json' ||
            base.startsWith('workbox-')
          ) {
            res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
          }
        }
      })
    );
    app.get('*', (req, res) => {
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      res.setHeader('Pragma', 'no-cache');
      res.setHeader('Expires', '0');
      res.sendFile(path.join(distPath, 'index.html'));
    });
    console.log('Production: Serving built client files from dist/.');
  }

  const httpServer = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Smart Business ERP Server running on port ${PORT}`);
  });

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exit(1);
  });

  let shuttingDown = false;
  const shutdown = () => {
    if (shuttingDown) return;
    shuttingDown = true;
    try {
      httpServer.closeAllConnections?.();
    } catch {
      // ignore
    }
    httpServer.close(() => {
      if (viteServer) {
        void viteServer.close().finally(() => process.exit(0));
      } else {
        process.exit(0);
      }
    });
    setTimeout(() => process.exit(0), 1000).unref();
  };

  process.once('SIGINT', shutdown);
  process.once('SIGTERM', shutdown);
}

startServer();
