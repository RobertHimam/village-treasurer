import { AlertTriangle } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export function SetupNotice({ detail }: { detail?: string }) {
  return (
    <Alert variant="warning">
      <AlertTriangle />
      <AlertTitle>Aplikasi belum siap dipakai</AlertTitle>
      <AlertDescription>
        <p>
          Hubungi admin untuk menyelesaikan pengaturan aplikasi, lalu muat ulang
          halaman ini.
        </p>
        {detail ? <p className="mt-2 text-xs opacity-80">{detail}</p> : null}
      </AlertDescription>
    </Alert>
  );
}
