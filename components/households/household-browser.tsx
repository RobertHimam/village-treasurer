"use client";

import { useMemo, useState } from "react";
import { Search, UsersRound } from "lucide-react";
import { EmptyState } from "@/components/shell/empty-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { HouseholdCard, HouseholdRow } from "@/components/households/household-row";
import type { Household } from "@/lib/domain/types";

type StatusFilter = "all" | "active" | "inactive";

/** KK table with a text search and an active/inactive filter (ADR 0018). */
export function HouseholdBrowser({
  households,
  today,
  canWrite,
}: {
  households: Household[];
  today: string;
  canWrite: boolean;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return households.filter((household) => {
      if (status === "active" && !household.active) return false;
      if (status === "inactive" && household.active) return false;
      if (!needle) return true;
      return `${household.houseNo} ${household.headName}`
        .toLowerCase()
        .includes(needle);
    });
  }, [households, query, status]);

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end">
        <div className="flex-1 space-y-1">
          <Label htmlFor="kk-search" className="sr-only">
            Cari nama atau nomor rumah
          </Label>
          <div className="relative">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              id="kk-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Cari nama atau nomor rumah"
              className="pl-9"
            />
          </div>
        </div>
        <div className="space-y-1 sm:w-44">
          <Label htmlFor="kk-status" className="sr-only">
            Status
          </Label>
          <Select
            id="kk-status"
            value={status}
            onChange={(event) =>
              setStatus(event.target.value as StatusFilter)
            }
          >
            <option value="all">Semua KK</option>
            <option value="active">Aktif</option>
            <option value="inactive">Nonaktif</option>
          </Select>
        </div>
      </div>

      <p className="text-[11px] text-muted-foreground tabular-nums">
        Menampilkan {filtered.length} dari {households.length} KK
      </p>

      {filtered.length === 0 ? (
        <EmptyState
          icon={UsersRound}
          title="Tidak ada KK yang cocok"
          description="Ubah kata pencarian atau filter status untuk melihat KK lain."
          action={
            canWrite ? (
              <Button asChild variant="outline" className="min-h-11">
                <a href="/kk?aksi=baru">Tambah KK</a>
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <ul className="space-y-2 sm:hidden">
            {filtered.map((household) => (
              <HouseholdCard
                key={household.id}
                household={household}
                today={today}
                canWrite={canWrite}
              />
            ))}
          </ul>
          <div className="hidden overflow-x-auto sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nomor rumah</TableHead>
                  <TableHead>Kepala keluarga</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Tanggal mulai</TableHead>
                  {canWrite ? (
                    <TableHead className="text-right">Aksi</TableHead>
                  ) : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((household) => (
                  <HouseholdRow
                    key={household.id}
                    household={household}
                    today={today}
                    canWrite={canWrite}
                  />
                ))}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </div>
  );
}
