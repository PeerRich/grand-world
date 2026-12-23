"use client";

import { useRef, useState } from "react";
import { button } from "@/components/ui/button";
import { MESSAGE_MAX, MESSAGE_MIN, PLATFORMS, ROLES } from "@/lib/forms";
import type { Dict } from "@/lib/i18n/en";
import type { Locale } from "@/lib/i18n/config";

type T = Dict["form"];
type ErrorKey = keyof T["errors"];
type Field = "email" | "name" | "role" | "message";
const FIELDS: readonly string[] = ["email", "name", "role", "message"];
const EMAIL = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/;

function useSubmit(endpoint: string, t: T) {
  const form = useRef<HTMLFormElement>(null);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState<string | null>(null);

  const fail = (key: ErrorKey) => {
    setError(key);
    if (FIELDS.includes(key)) (form.current?.elements.namedItem(key) as HTMLElement | null)?.focus();
  };
  const send = async (body: Record<string, unknown>, success: string) => {
    if (sending) return;
    setError(null);
    setSending(true);
    try {
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (res.ok) return setDone(success);
      const { error: code } = (await res.json().catch(() => ({}))) as { error?: string };
      fail(code && code in t.errors ? (code as ErrorKey) : "unavailable");
    } catch {
      fail("network");
    } finally {
      setSending(false);
    }
  };
  /** Props that tie an input to its error message. */
  const invalid = (f: Field) => (error === f ? { "aria-invalid": true, "aria-describedby": `${f}-error` } : {});
  const message = (f: Field) => error === f && <p className="mt-1.5 text-brake" id={`${f}-error`} role="alert">{t.errors[f]}</p>;
  const general = error && !FIELDS.includes(error) && <p className="border-brake border-s-2 ps-4 text-brake" role="alert">{t.errors[error]}</p>;
  /** An error goes away as soon as its field, or for a general error any field, is edited. */
  const onInput = (e: React.FormEvent) => {
    if (error && (!FIELDS.includes(error) || (e.target as HTMLInputElement).name === error)) setError(null);
  };
  return { form, sending, done, send, fail, invalid, message, general, onInput };
}

const Honeypot = () => (
  <div aria-hidden="true" className="absolute size-px overflow-hidden opacity-0"><input autoComplete="off" name="website" tabIndex={-1} /></div>
);
const Done = ({ children }: { children: React.ReactNode }) => (
  <p className="heading border-signal border-s-4 py-3 ps-5 text-2xl" ref={(el) => el?.focus()} role="status" tabIndex={-1}>{children}</p>
);

export function WaitlistForm({ t, locale }: { t: T; locale: Locale }) {
  const s = useSubmit("/api/waitlist", t);
  if (s.done) return <Done>{s.done}</Done>;
  return (
    <form
      className="relative space-y-6"
      noValidate
      onInput={s.onInput}
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        const steam = (e.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "steam";
        const email = String(data.get("email")).trim();
        if (!EMAIL.test(email)) return s.fail("email");
        s.send({ email, platforms: data.getAll("platforms"), steam, locale, website: data.get("website") }, steam ? t.joinedSteam : t.joined);
      }}
      ref={s.form}
    >
      <Honeypot />
      <div>
        <label className="font-semibold" htmlFor="email">{t.email}</label>
        <input autoCapitalize="none" autoComplete="email" className="field mt-2" dir="ltr" id="email" inputMode="email" name="email" placeholder={t.emailHint} spellCheck={false} type="email" {...s.invalid("email")} />
        {s.message("email")}
      </div>
      <fieldset>
        <legend className="font-semibold">{t.platforms}</legend>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {PLATFORMS.map((p) => (
            <label className="flex min-h-12 cursor-pointer items-center gap-2.5 rounded-md border border-input px-3 transition-colors hover:border-muted-foreground has-checked:border-sodium has-focus-visible:ring-2 has-focus-visible:ring-ring" key={p}>
              <input className="size-4 accent-sodium outline-none" name="platforms" type="checkbox" value={p} />
              {p === "browser" ? t.browser : { windows: "Windows", mac: "Mac", linux: "Linux" }[p]}
            </label>
          ))}
        </div>
      </fieldset>
      {s.general}
      <div className="flex flex-wrap gap-3">
        <button className={button()} aria-disabled={s.sending} type="submit" value="game">{s.sending ? t.sending : t.join}</button>
        <button className={button({ variant: "outline" })} aria-disabled={s.sending} type="submit" value="steam">{t.steam}</button>
      </div>
      <p className="text-base text-muted-foreground">{t.steamNote} {t.privacy}</p>
    </form>
  );
}

export function FoundationForm({ t, locale }: { t: T; locale: Locale }) {
  const s = useSubmit("/api/foundation", t);
  if (s.done) return <Done>{s.done}</Done>;
  return (
    <form
      className="relative space-y-6"
      noValidate
      onInput={s.onInput}
      onSubmit={(e) => {
        e.preventDefault();
        const v = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
        if (!v.name.trim()) return s.fail("name");
        if (!EMAIL.test(v.email.trim())) return s.fail("email");
        if (!v.role) return s.fail("role");
        if (v.message.trim().length < MESSAGE_MIN) return s.fail("message");
        s.send({ ...v, locale }, t.applied);
      }}
      ref={s.form}
    >
      <Honeypot />
      <div className="grid gap-6 sm:grid-cols-2">
        <div>
          <label className="font-semibold" htmlFor="name">{t.name}</label>
          <input autoComplete="name" className="field mt-2" id="name" maxLength={120} name="name" {...s.invalid("name")} />
          {s.message("name")}
        </div>
        <div>
          <label className="font-semibold" htmlFor="email">{t.email}</label>
          <input autoCapitalize="none" autoComplete="email" className="field mt-2" dir="ltr" id="email" inputMode="email" name="email" placeholder={t.emailHint} spellCheck={false} type="email" {...s.invalid("email")} />
          {s.message("email")}
        </div>
        <div>
          <label className="font-semibold" htmlFor="role">{t.role}</label>
          <select className="field mt-2" defaultValue="" id="role" name="role" {...s.invalid("role")}>
            <option disabled value="">{t.rolePick}</option>
            {ROLES.map((r) => <option key={r} value={r}>{t.roles[r]}</option>)}
          </select>
          {s.message("role")}
        </div>
        <div>
          <label className="font-semibold" htmlFor="github">{t.github} <span className="font-normal text-muted-foreground">({t.optional})</span></label>
          <input autoCapitalize="none" autoComplete="off" className="field mt-2" dir="ltr" id="github" maxLength={40} name="github" spellCheck={false} />
        </div>
      </div>
      <div>
        <label className="font-semibold" htmlFor="message">{t.message}</label>
        <textarea className="field mt-2 min-h-36 resize-y" id="message" maxLength={MESSAGE_MAX} name="message" placeholder={t.messageHint} {...s.invalid("message")} />
        {s.message("message")}
      </div>
      {s.general}
      <button className={button()} aria-disabled={s.sending} type="submit">{s.sending ? t.sending : t.apply}</button>
      <p className="text-base text-muted-foreground">{t.privacy}</p>
    </form>
  );
}
