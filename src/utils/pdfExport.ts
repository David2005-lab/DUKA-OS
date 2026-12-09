import { jsPDF } from "jspdf";
import { Invoice, Quotation, BusinessConfig } from "../types";

const uint8ToBase64 = (bytes: Uint8Array): string => {
  let binary = "";
  const chunkSize = 0x4000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
};

export interface GeneratedPdfAttachment {
  filename: string;
  mimeType: "application/pdf";
  contentBase64: string;
}

/**
 * Builds the jsPDF document for an individual Invoice or Quotation.
 */
export const buildSingleDocumentPDF = (
  invoice: Invoice | null,
  quotation: Quotation | null,
  profile: BusinessConfig | null,
  _language?: "SW" | "EN"
): { doc: jsPDF; docName: string } => {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const isInvoice = !!invoice;
  const docName = isInvoice
    ? `Invoice_${invoice.invoiceNumber}`
    : `Quotation_${quotation?.quotationNumber || "DOC"}`;

  // Global layout settings
  const leftMargin = 14;
  const rightMargin = 196;
  const pageHeight = 297;
  let y = 18;

  // Color palette
  const colPrimary = [15, 23, 42]; // Slate 900
  const colTextDark = [15, 23, 42]; // Slate 900
  const colTextMuted = [100, 116, 139]; // Slate 500
  const colSuccess = [16, 185, 129]; // Emerald 600

  // --- HEADER SECTION ---
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  const companyName = profile?.name || "DUKA OS ENTERPRISE";
  doc.text(companyName.toUpperCase(), leftMargin, y);

  // Document Type Header on the Right
  doc.setFontSize(15);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  const docTypeHeader = isInvoice ? "COMMERCIAL INVOICE" : "PROFORMA QUOTATION";
  doc.text(docTypeHeader, rightMargin, y, { align: "right" });

  y += 6;

  // Left Column: Business details
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  const bizAddr = profile?.address || "Kinondoni Plaza, Dar es Salaam";
  const bizReg = `${profile?.region || "Dar es Salaam"}, ${profile?.country || "Tanzania"}`;
  const bizTin = `TIN: ${profile?.tinNumber || "111-222-333"} | VAT: ${profile?.vatNumber || "VAT-444-555"}`;
  const bizEmail = `Email: ${profile?.email || "info@devtek.co.tz"}`;
  const bizTel = `Phone: ${profile?.phone || "+255 754 000 111"}`;

  doc.text(bizAddr, leftMargin, y);
  doc.text(bizReg, leftMargin, y + 4);
  doc.line(leftMargin, y + 6.5, leftMargin + 90, y + 6.5);
  doc.text(bizTin, leftMargin, y + 10);
  doc.text(`${bizEmail}  |  ${bizTel}`, leftMargin, y + 14);

  // Right Column: Document Metadata Box
  doc.setFontSize(9);
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);

  const metaRows: [string, string][] = isInvoice && invoice
    ? [
        ["Invoice Number:", invoice.invoiceNumber],
        ["Issue Date:", invoice.invoiceDate],
        ["Due Date:", invoice.dueDate],
        ["Prepared By:", invoice.salesperson],
        ["Payment Status:", invoice.status.toUpperCase()],
      ]
    : quotation
      ? [
          ["Quotation Number:", quotation.quotationNumber],
          ["Issue Date:", quotation.date],
          ["Pricing Tier:", quotation.pricingType.toUpperCase()],
          ["Prepared By:", quotation.salesperson],
          ["Document Status:", "ACTIVE QUOTATION"],
        ]
      : [];

  let metaY = y;
  metaRows.forEach(([lbl, val]) => {
    doc.setFont("helvetica", "bold");
    doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
    doc.text(lbl, rightMargin - 45, metaY, { align: "right" });

    if (val.includes("PAID")) {
      doc.setTextColor(colSuccess[0], colSuccess[1], colSuccess[2]);
    } else {
      doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
    }
    doc.setFont("helvetica", "bold");
    doc.text(val, rightMargin, metaY, { align: "right" });
    metaY += 4.5;
  });

  y += 18;

  // Separator line
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(leftMargin, y, rightMargin, y);

  y += 7;

  // --- BILL TO / CLIENT SECTION ---
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  const clientHeading = isInvoice ? "BILL TO:" : "PREPARED FOR:";
  doc.text(clientHeading, leftMargin, y);

  const grandTotalText = isInvoice && invoice
    ? `TZS ${invoice.grandTotal.toLocaleString()}`
    : quotation
      ? `TZS ${quotation.grandTotal.toLocaleString()}`
      : "TZS 0";

  doc.text("TOTAL AMOUNT (TZS):", rightMargin, y, { align: "right" });

  y += 4.5;

  // Client Details text
  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
  const clientName = isInvoice && invoice
    ? invoice.customerDetails.fullName
    : quotation
      ? quotation.clientName
      : "Standard Customer";
  doc.text(clientName, leftMargin, y);

  // Amount badge statement
  doc.setFontSize(14);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text(grandTotalText, rightMargin, y, { align: "right" });

  y += 4.5;

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);

  if (isInvoice && invoice) {
    const cCompany = invoice.customerDetails.companyName ? `${invoice.customerDetails.companyName}` : "";
    const cAddr = `${invoice.customerDetails.address || "Main Street"}, ${invoice.customerDetails.region || "Dar es Salaam"}`;
    const cContact = `Phone: ${invoice.customerDetails.phone || "---"} | Email: ${invoice.customerDetails.email || "---"}`;
    const cTin = invoice.customerDetails.tinNumber ? `TIN: ${invoice.customerDetails.tinNumber}` : "";

    let customerStartY = y;
    if (cCompany) {
      doc.text(cCompany, leftMargin, customerStartY);
      customerStartY += 4;
    }
    doc.text(cAddr, leftMargin, customerStartY);
    doc.text(cContact, leftMargin, customerStartY + 4);
    if (cTin) {
      doc.text(cTin, leftMargin, customerStartY + 8);
      y = customerStartY + 12;
    } else {
      y = customerStartY + 8;
    }
  } else {
    doc.text(quotation?.salesperson ? `Prepared By: ${quotation.salesperson}` : "Customer Quotation Record", leftMargin, y);
    y += 6;
  }

  y += 5;

  // --- ITEMIZED TABLE SECTION ---
  doc.setFillColor(241, 245, 249);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 8, "F");

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8.5);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);

  const colXItem = 16;
  const colXSku = 95;
  const colXUnitPrice = 138;
  const colXQty = 162;
  const colXTotal = 194;

  doc.text("Item Description", colXItem, y + 5.5);
  doc.text("SKU", colXSku, y + 5.5);
  doc.text("Unit Price (TZS)", colXUnitPrice, y + 5.5, { align: "right" });
  doc.text("Qty", colXQty, y + 5.5, { align: "center" });
  doc.text("Line Total (TZS)", colXTotal, y + 5.5, { align: "right" });

  y += 12;

  const items = isInvoice && invoice
    ? invoice.items.map(it => ({
        name: it.productName,
        sku: it.sku || "N/A",
        unitPrice: it.unitPrice,
        quantity: it.quantity,
        total: it.unitPrice * it.quantity,
      }))
    : quotation
      ? quotation.items.map(it => ({
          name: it.productName,
          sku: it.sku || "N/A",
          unitPrice: it.price,
          quantity: it.qty,
          total: it.price * it.qty,
        }))
      : [];

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);

  items.forEach((item, index) => {
    if (y > 255) {
      doc.setFontSize(7.5);
      doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
      doc.text("Continued on next page...", rightMargin, pageHeight - 10, { align: "right" });
      doc.addPage();
      y = 20;

      doc.setFillColor(241, 245, 249);
      doc.rect(leftMargin, y, rightMargin - leftMargin, 8, "F");
      doc.setFont("helvetica", "bold");
      doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);

      doc.text("Item Description", colXItem, y + 5.5);
      doc.text("SKU", colXSku, y + 5.5);
      doc.text("Unit Price (TZS)", colXUnitPrice, y + 5.5, { align: "right" });
      doc.text("Qty", colXQty, y + 5.5, { align: "center" });
      doc.text("Line Total (TZS)", colXTotal, y + 5.5, { align: "right" });

      y += 12;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
    }

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(leftMargin, y - 3.5, rightMargin - leftMargin, 6.5, "F");
    }

    const shortName = item.name.length > 40 ? `${item.name.substring(0, 38)}...` : item.name;
    const skuLabel = item.sku;

    doc.setFont("helvetica", "bold");
    doc.text(shortName, colXItem, y);
    doc.setFont("helvetica", "normal");
    doc.text(skuLabel, colXSku, y);
    doc.text(item.unitPrice.toLocaleString(), colXUnitPrice, y, { align: "right" });
    doc.setFont("helvetica", "bold");
    doc.text(item.quantity.toString(), colXQty, y, { align: "center" });
    doc.text(item.total.toLocaleString(), colXTotal, y, { align: "right" });

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.35);
    doc.line(leftMargin, y + 3, rightMargin, y + 3);

    y += 7.5;
  });

  y += 3;

  // --- FINANCIALS BLOCK ---
  if (y > 220) {
    doc.addPage();
    y = 20;
  }

  const currentTotal = isInvoice && invoice
    ? invoice.grandTotal
    : quotation
      ? quotation.grandTotal
      : 0;
  const subTotalCalc = currentTotal / 1.18;
  const vatTotalCalc = currentTotal - subTotalCalc;

  const totalsBoxX = rightMargin - 90;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);

  doc.text("Subtotal (Excl. VAT):", totalsBoxX, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
  doc.text(`TZS ${Math.round(subTotalCalc).toLocaleString()}`, rightMargin, y, { align: "right" });

  y += 5;

  doc.setFont("helvetica", "normal");
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);
  doc.text("Value Added Tax (VAT 18%):", totalsBoxX, y);
  doc.setFont("helvetica", "bold");
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
  doc.text(`TZS ${Math.round(vatTotalCalc).toLocaleString()}`, rightMargin, y, { align: "right" });

  y += 5.5;

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.5);
  doc.line(totalsBoxX, y, rightMargin, y);

  y += 5;

  doc.setFont("helvetica", "bold");
  doc.setFontSize(11);
  doc.setTextColor(colPrimary[0], colPrimary[1], colPrimary[2]);
  doc.text("TOTAL AMOUNT DUE (TZS):", totalsBoxX, y);
  doc.text(`TZS ${currentTotal.toLocaleString()}`, rightMargin, y, { align: "right" });

  y += 18;

  // --- SECURITY FOOTER SEAL BLOCK ---
  doc.setDrawColor(203, 213, 225);
  doc.setLineWidth(0.45);
  doc.setLineDashPattern([2.5, 2.5], 0);
  doc.rect(leftMargin, y, rightMargin - leftMargin, 26);
  doc.setLineDashPattern([], 0);

  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(colTextDark[0], colTextDark[1], colTextDark[2]);
  doc.text("DIGITAL VERIFICATION & AUTHORIZED SEAL", leftMargin + 4, y + 5);

  doc.setFont("helvetica", "normal");
  doc.setFontSize(7.5);
  doc.setTextColor(colTextMuted[0], colTextMuted[1], colTextMuted[2]);

  const refCode = isInvoice && invoice
    ? invoice.refNumber || `DUKAOS-INV-${invoice.id.substring(0, 8)}`
    : quotation
      ? `DUKAOS-QTN-${quotation.id.substring(0, 8)}`
      : "DUKAOS-VERIFIED-DOC";

  const stampLabel = profile?.companyStamp || "OFFICIAL REGISTERED COMPLIANCE SEAL - DUKA OS";
  const complianceLine1 = "This commercial document is officially recorded and verified in Duka OS Enterprise Suite.";
  const complianceLine2 = `Verification Reference: [ ${refCode} ]   |   Authorized Seal: "${stampLabel}"`;

  doc.text(complianceLine1, leftMargin + 4, y + 11);
  doc.text(complianceLine2, leftMargin + 4, y + 16);
  doc.text(
    `Generated by ${companyName} on ${new Date().toLocaleDateString("en-US")} | Powered by DEV TEK INNOVATION`,
    leftMargin + 4,
    y + 21
  );

  return { doc, docName };
};

/**
 * Compiles a clean, professional vector PDF for an individual Invoice or Quotation,
 * and triggers a client-side download.
 */
export const exportSingleDocumentToPDF = (
  invoice: Invoice | null,
  quotation: Quotation | null,
  profile: BusinessConfig | null,
  language?: "SW" | "EN"
) => {
  const { doc, docName } = buildSingleDocumentPDF(invoice, quotation, profile, language);
  doc.save(`${docName}.pdf`);
};

/**
 * Returns a base64-encoded PDF attachment for an Invoice or Quotation so it can be attached to emails.
 */
export const generateSingleDocumentPdfBase64 = (
  invoice: Invoice | null,
  quotation: Quotation | null,
  profile: BusinessConfig | null
): GeneratedPdfAttachment | null => {
  if (!invoice && !quotation) return null;
  const { doc, docName } = buildSingleDocumentPDF(invoice, quotation, profile);
  const buffer = doc.output("arraybuffer");
  return {
    filename: `${docName}.pdf`,
    mimeType: "application/pdf",
    contentBase64: uint8ToBase64(new Uint8Array(buffer)),
  };
};

/**
 * Generates an official vector Price List / Quotation PDF for PriceCatalog email attachments.
 */
export const generatePriceListPdfBase64 = (params: {
  quotationNumber: string;
  clientName?: string;
  customerPhone?: string;
  customerEmail?: string;
  pricingType: "both" | "retail" | "wholesale";
  items: Array<{
    name: string;
    sku: string;
    category: string;
    sellingPrice: number;
    wholesalePrice: number;
    stockQty: number;
  }>;
  profile: BusinessConfig | null;
  preparedBy?: string;
}): GeneratedPdfAttachment => {
  const doc = new jsPDF({
    orientation: "portrait",
    unit: "mm",
    format: "a4",
  });

  const leftMargin = 14;
  const rightMargin = 196;
  let y = 18;
  const companyName = params.profile?.name || "DUKA OS ENTERPRISE";

  // Header
  doc.setTextColor(15, 23, 42);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(16);
  doc.text(companyName.toUpperCase(), leftMargin, y);

  doc.setFontSize(14);
  doc.setTextColor(79, 70, 229);
  doc.text("OFFICIAL PRICE SHEET", rightMargin, y, { align: "right" });

  y += 6;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(params.profile?.address || "Dar es Salaam, Tanzania", leftMargin, y);
  doc.text(
    `Email: ${params.profile?.email || "sales@dukaos.co.tz"}  |  Tel: ${params.profile?.phone || "+255 754 000 111"}`,
    leftMargin,
    y + 4.5
  );

  doc.setFont("helvetica", "bold");
  doc.setTextColor(15, 23, 42);
  doc.text(`Ref: ${params.quotationNumber}`, rightMargin, y, { align: "right" });
  doc.setFont("helvetica", "normal");
  doc.text(`Date: ${new Date().toLocaleDateString("en-US")}`, rightMargin, y + 4.5, { align: "right" });

  y += 11;
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.4);
  doc.line(leftMargin, y, rightMargin, y);

  y += 7;
  doc.setFont("helvetica", "bold");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text("PREPARED FOR:", leftMargin, y);
  doc.text("PRICING TIER:", rightMargin, y, { align: "right" });

  y += 4.5;
  doc.setFontSize(10.5);
  doc.setTextColor(15, 23, 42);
  doc.text(params.clientName?.trim() || "Valued Customer", leftMargin, y);
  doc.text(params.pricingType.toUpperCase(), rightMargin, y, { align: "right" });

  y += 4.5;
  doc.setFont("helvetica", "normal");
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  const clientContacts = [
    params.customerPhone?.trim() ? `Phone: ${params.customerPhone.trim()}` : "",
    params.customerEmail?.trim() ? `Email: ${params.customerEmail.trim()}` : "",
  ]
    .filter(Boolean)
    .join("  |  ");
  if (clientContacts) {
    doc.text(clientContacts, leftMargin, y);
    y += 6;
  } else {
    y += 3;
  }

  const drawTableHeader = () => {
    doc.setFillColor(241, 245, 249);
    doc.rect(leftMargin, y, rightMargin - leftMargin, 8, "F");
    doc.setFont("helvetica", "bold");
    doc.setFontSize(8);
    doc.setTextColor(15, 23, 42);
    doc.text("#", leftMargin + 2, y + 5.3);
    doc.text("Product / SKU", leftMargin + 10, y + 5.3);
    if (params.pricingType !== "wholesale") {
      doc.text("Retail (TZS)", params.pricingType === "both" ? 138 : 164, y + 5.3, { align: "right" });
    }
    if (params.pricingType !== "retail") {
      doc.text("Wholesale (TZS)", 168, y + 5.3, { align: "right" });
    }
    doc.text("Stock", rightMargin - 2, y + 5.3, { align: "right" });
    y += 12;
  };

  drawTableHeader();

  doc.setFontSize(8.5);
  params.items.forEach((item, index) => {
    if (y > 265) {
      doc.addPage();
      y = 20;
      drawTableHeader();
    }

    if (index % 2 === 1) {
      doc.setFillColor(248, 250, 252);
      doc.rect(leftMargin, y - 3.5, rightMargin - leftMargin, 7, "F");
    }

    doc.setTextColor(15, 23, 42);
    doc.setFont("helvetica", "bold");
    doc.text(String(index + 1), leftMargin + 2, y);
    const label = `${item.name.substring(0, 38)} (${item.sku})`;
    doc.text(label, leftMargin + 10, y);

    doc.setFont("helvetica", "normal");
    if (params.pricingType !== "wholesale") {
      doc.text(
        item.sellingPrice.toLocaleString(),
        params.pricingType === "both" ? 138 : 164,
        y,
        { align: "right" }
      );
    }
    if (params.pricingType !== "retail") {
      doc.setTextColor(79, 70, 229);
      doc.setFont("helvetica", "bold");
      doc.text(item.wholesalePrice.toLocaleString(), 168, y, { align: "right" });
    }

    doc.setTextColor(item.stockQty > 0 ? 16 : 225, item.stockQty > 0 ? 185 : 29, item.stockQty > 0 ? 129 : 72);
    doc.setFont("helvetica", "bold");
    doc.text(item.stockQty > 0 ? `${item.stockQty} pcs` : "Out", rightMargin - 2, y, { align: "right" });

    doc.setDrawColor(241, 245, 249);
    doc.setLineWidth(0.3);
    doc.line(leftMargin, y + 3, rightMargin, y + 3);
    y += 7.5;
  });

  y += 6;
  if (y > 265) {
    doc.addPage();
    y = 20;
  }

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Prepared by: ${params.preparedBy || "Sales Desk"}  |  Prices subject to stock availability  |  ${companyName}`,
    leftMargin,
    y
  );

  const safeRef = (params.quotationNumber || "PriceSheet").replace(/[^a-zA-Z0-9_-]/g, "_");
  const buffer = doc.output("arraybuffer");
  return {
    filename: `Price_Sheet_${safeRef}.pdf`,
    mimeType: "application/pdf",
    contentBase64: uint8ToBase64(new Uint8Array(buffer)),
  };
};
