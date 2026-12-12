"use client";

import { useState } from "react";
import { useConvex } from "convex/react";
import { toast } from "sonner";
import { Download, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { format } from "date-fns";
import { api } from "@/convex/_generated/api";
import type { FunctionArgs, FunctionReturnType } from "convex/server";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { formatDate } from "@/lib/format";
import { buildCsv, buildXlsx, download, type XlsxCell, type XlsxColumn } from "@/lib/xlsx";

type Args = FunctionArgs<typeof api.licences.exportRows>;
type Row = FunctionReturnType<typeof api.licences.exportRows>[number];

function statusText(r: Row) {
  if (r.status === "revoked") return "Revoked";
  if (r.status === "pending") return "Pending approval";
  if (r.daysLeft < 0) return "Expired";
  if (r.daysLeft <= 90) return "Due for renewal";
  return "Valid";
}

const COLUMNS: { header: string; width: number; value: (r: Row) => XlsxCell }[] = [
  { header: "Licence no.", width: 26, value: (r) => r.licenceNo },
  { header: "Holder", width: 36, value: (r) => r.holder },
  { header: "Category", width: 18, value: (r) => r.category },
  { header: "Licence type", width: 13, value: (r) => r.licenceType },
  { header: "Zone", width: 14, value: (r) => r.zone },
  { header: "State", width: 14, value: (r) => r.state },
  { header: "Address", width: 44, value: (r) => r.address },
  { header: "Chain", width: 16, value: (r) => r.chain },
  { header: "Contact person", width: 24, value: (r) => r.contactPerson },
  { header: "Contact role", width: 16, value: (r) => r.contactRole },
  { header: "Phone", width: 18, value: (r) => r.phone },
  { header: "Email", width: 28, value: (r) => r.email },
  { header: "Screens", width: 9, value: (r) => r.screensNow },
  { header: "Seats", width: 9, value: (r) => r.seatsNow },
  { header: "Issued", width: 13, value: (r) => (r.status === "pending" ? undefined : new Date(r.issuedAt)) },
  { header: "Expires", width: 13, value: (r) => (r.status === "pending" ? undefined : new Date(r.expiresAt)) },
  { header: "Days left", width: 10, value: (r) => (r.status === "active" ? r.daysLeft : undefined) },
  { header: "Status", width: 17, value: statusText },
  { header: "Revocation reason", width: 32, value: (r) => r.revocation?.reason },
  { header: "Remarks", width: 40, value: (r) => r.remarks },
];

/** Downloads every licence matching the current filters (not only the rows on screen). */
export function ExportMenu({ args, fileStem, disabled }: { args: Args; fileStem: string; disabled?: boolean }) {
  const convex = useConvex();
  const [busy, setBusy] = useState(false);

  async function run(kind: "xlsx" | "csv") {
    setBusy(true);
    try {
      const rows = await convex.query(api.licences.exportRows, args);
      const columns: XlsxColumn[] = COLUMNS.map(({ header, width }) => ({ header, width }));
      const cells = rows.map((r) => COLUMNS.map((c) => c.value(r)));
      const name = `${fileStem} ${format(new Date(), "yyyy-MM-dd")}.${kind}`;
      download(kind === "xlsx" ? buildXlsx("Licences", columns, cells) : buildCsv(columns, cells, formatDate), name);
      toast.success("Export ready", {
        description: `${rows.length} ${rows.length === 1 ? "licence" : "licences"} · ${name}`,
      });
    } catch {
      toast.error("The export did not work. Try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<Button variant="outline" size="sm" disabled={disabled || busy} className="h-10 md:h-8" />}
      >
        {busy ? <Loader2 className="animate-spin" /> : <Download />} Export
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-52">
        {/* Base UI requires a menu label to sit inside a group. */}
        <DropdownMenuGroup>
          <DropdownMenuLabel>
            <span className="text-[12px]">Licences matching these filters</span>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="min-h-11 md:min-h-8" onClick={() => run("xlsx")}>
            <FileSpreadsheet /> Excel (.xlsx)
          </DropdownMenuItem>
          <DropdownMenuItem className="min-h-11 md:min-h-8" onClick={() => run("csv")}>
            <FileText /> CSV (.csv)
          </DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
