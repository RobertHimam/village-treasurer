"use client";

import { useActionState, useState } from "react";
import { AlertCircle, ArrowRight, Eye, EyeOff } from "lucide-react";
import { loginAction } from "@/app/actions/auth";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Separator } from "@/components/ui/separator";
import { IDLE_STATE } from "@/lib/server/action-result";

export function LoginForm() {
  const [state, action, pending] = useActionState(loginAction, IDLE_STATE);
  const [showPassword, setShowPassword] = useState(false);

  return (
    <form action={action} className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="bendahara@contoh.id"
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="password">Kata sandi</Label>
        <div className="relative">
          <Input
            id="password"
            name="password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            className="pr-12"
          />
          <button
            type="button"
            onClick={() => setShowPassword((value) => !value)}
            aria-label={
              showPassword
                ? "Sembunyikan kata sandi"
                : "Tampilkan kata sandi"
            }
            aria-pressed={showPassword}
            className="absolute inset-y-0 right-0 inline-flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:text-foreground focus-visible:border-blue focus-visible:ring-[4px] focus-visible:ring-blue/15 focus-visible:outline-none"
          >
            {showPassword ? (
              <EyeOff className="size-4" aria-hidden="true" />
            ) : (
              <Eye className="size-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
      {state.status === "error" ? (
        <Alert variant="destructive">
          <AlertCircle />
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      ) : null}
      <p className="hidden text-[11.5px] text-muted-foreground sm:block">
        Lupa kata sandi? Hubungi pengurus RT.
      </p>
      <Button type="submit" className="min-h-11 w-full" disabled={pending}>
        {pending ? "Memeriksa…" : "Masuk"}
        {pending ? null : <ArrowRight aria-hidden="true" />}
      </Button>
      <div className="hidden sm:block">
        <Separator />
        <p className="mt-4 text-center text-[11px] text-muted-foreground">
          Aplikasi pencatatan kas internal RT
        </p>
      </div>
    </form>
  );
}
