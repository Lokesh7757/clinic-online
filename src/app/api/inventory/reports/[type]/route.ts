import { NextRequest, NextResponse } from "next/server";
import { AppError, errorResponse } from "@/lib/errors";
import { requirePermission } from "@/lib/require-user";
import {
  csvCell,
  getInventoryOverview,
  listBatches,
  listPurchases,
} from "@/modules/inventory/sql-service";

function buildCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ].join("\r\n");
}

function formatRupees(paise: number): string {
  return (paise / 100).toFixed(2);
}

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ type: string }> },
) {
  try {
    await requirePermission("inventory.view");
    const { type } = await context.params;
    const { searchParams } = new URL(request.url);
    const format = searchParams.get("format") ?? "json";

    if (type === "stock" || type === "valuation") {
      const { summary, items } = await getInventoryOverview();
      if (format === "csv") {
        const headers =
          type === "valuation"
            ? [
                "Medicine",
                "Generic Name",
                "Strength",
                "Form",
                "Available Qty",
                "Avg Purchase Rate (INR)",
                "Current Selling Price (INR)",
                "Purchase Value (INR)",
                "Selling Value (INR)",
              ]
            : [
                "Medicine",
                "Generic Name",
                "Category",
                "Available Qty",
                "Expired Qty",
                "Min Stock Level",
                "Reorder Qty",
                "Earliest Expiry",
                "Stock Status",
              ];
        const rows = items.map((item) =>
          type === "valuation"
            ? [
                item.name,
                item.genericName ?? "",
                item.strength ?? "",
                item.form ?? "",
                item.availableQty,
                formatRupees(item.avgPurchaseRatePaise),
                formatRupees(item.currentSellingPricePaise),
                formatRupees(item.purchaseValuePaise),
                formatRupees(item.sellingValuePaise),
              ]
            : [
                item.name,
                item.genericName ?? "",
                item.category ?? "",
                item.availableQty,
                item.expiredQty,
                item.minimumStockLevel,
                item.reorderQuantity,
                item.earliestExpiry ?? "",
                item.stockStatus,
              ],
        );
        return new NextResponse(buildCsv(headers, rows), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": `attachment; filename="inventory-${type}-report.csv"`,
          },
        });
      }
      return NextResponse.json({ summary, items });
    }

    if (type === "expiry") {
      const batches = await listBatches();
      const filtered = batches.filter(
        (b) => b.availableQuantity > 0 && b.expiryStatus !== "SAFE",
      );
      if (format === "csv") {
        const headers = [
          "Medicine",
          "Supplier",
          "Batch Number",
          "Expiry Date",
          "Expiry Status",
          "Available Qty",
          "Purchase Rate (INR)",
          "Selling Price (INR)",
        ];
        const rows = filtered.map((b) => [
          b.medicineName,
          b.supplierName,
          b.batchNumber,
          b.expiryDate,
          b.expiryStatus,
          b.availableQuantity,
          formatRupees(b.purchaseRatePaise),
          formatRupees(b.sellingPricePaise),
        ]);
        return new NextResponse(buildCsv(headers, rows), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="inventory-expiry-report.csv"',
          },
        });
      }
      return NextResponse.json({ items: filtered });
    }

    if (type === "purchases") {
      const purchases = await listPurchases();
      if (format === "csv") {
        const headers = [
          "Purchase Number",
          "Supplier",
          "Supplier Invoice #",
          "Purchase Date",
          "Status",
          "Payment Status",
          "Items",
          "Grand Total (INR)",
        ];
        const rows = purchases.map((p) => [
          p.purchaseNumber,
          p.supplierName,
          p.supplierInvoiceNumber ?? "",
          p.purchaseDate,
          p.status,
          p.paymentStatus,
          p.itemCount,
          formatRupees(p.grandTotalPaise),
        ]);
        return new NextResponse(buildCsv(headers, rows), {
          headers: {
            "Content-Type": "text/csv; charset=utf-8",
            "Content-Disposition": 'attachment; filename="inventory-purchases-report.csv"',
          },
        });
      }
      return NextResponse.json({ items: purchases });
    }

    throw new AppError(
      "Unknown report type. Use stock, expiry, valuation, or purchases.",
      "INVALID_REPORT_TYPE",
      400,
    );
  } catch (error) {
    return errorResponse(error);
  }
}
