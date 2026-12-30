"use client";

import { useRouter } from "next/navigation";
import { signIn } from "next-auth/react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { z } from "zod";

const schema = z.object({ email: z.string().email(), password: z.string().min(1) });

export function LoginForm() {
  const router = useRouter();
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<z.infer<typeof schema>>({ resolver: zodResolver(schema) });

  async function submit(values: z.infer<typeof schema>) {
    const result = await signIn("credentials", { ...values, redirect: false, redirectTo: "/dashboard" });
    if (result?.error) setError("root", { message: "Sign-in failed. Check your credentials and try again." });
    else {
      router.push("/dashboard");
      router.refresh();
    }
  }

  return <form onSubmit={handleSubmit(submit)} className="mt-7 space-y-4">
    <label className="block text-sm font-medium">Email<input {...register("email")} type="email" autoComplete="username" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" /></label>
    {errors.email && <p role="alert" className="text-sm text-red-700">{errors.email.message}</p>}
    <label className="block text-sm font-medium">Password<input {...register("password")} type="password" autoComplete="current-password" className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2.5" /></label>
    {errors.password && <p role="alert" className="text-sm text-red-700">{errors.password.message}</p>}
    {errors.root && <p role="alert" className="text-sm text-red-700">{errors.root.message}</p>}
    <button disabled={isSubmitting} className="w-full rounded-lg bg-teal-700 px-4 py-2.5 font-medium text-white disabled:opacity-60">{isSubmitting ? "Signing in…" : "Sign in"}</button>
  </form>;
}
