"use client";

import { useState, type FormEvent } from "react";

export function QuoteForm({
  quantity,
  laminate,
  processing,
  shipping,
}: {
  quantity: number;
  laminate: string;
  processing: string;
  shipping: string;
}) {
  const [custom, setCustom] = useState(false);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const specs = laminate + " laminate · " + processing + " processing · " + shipping + " shipping";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setStatus("Sending…");
    try {
      const response = await fetch("/api/quotes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: data.get("name"),
          contact: data.get("contact"),
          stickerType: data.get("stickerType"),
          quantity: custom ? Number(data.get("quantity")) : quantity,
          size: data.get("size"),
          notes: [custom ? "" : specs, data.get("notes")].filter(Boolean).join("\n"),
        }),
      });
      const body = await response.json();
      if (body.mock) {
        setStatus("Quote requests are unavailable here. Your request wasn’t saved.");
      } else if (response.ok && body.ok) {
        form.reset();
        setCustom(false);
        setStatus(body.message);
      } else setStatus(body.error || "Couldn’t save. Review your details and try again.");
    } catch {
      setStatus("Couldn’t confirm your request. Check your connection.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4">
      <fieldset disabled={busy} className="grid gap-4">
        <label className="flex items-center gap-3 min-h-11">
          <input
            type="checkbox"
            checked={!custom}
            onChange={(e) => setCustom(!e.target.checked)}
            className="size-5 shrink-0 accent-cyan-300"
          />
          <span>
            Use my estimate{" "}
            <span className="block text-sm text-slate-300">
              {quantity} stickers · {specs}
            </span>
          </span>
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="form-label">
            Name
            <input
              name="name"
              autoComplete="name"
              className="form-input"
              maxLength={120}
              required
            />
          </label>
          <label className="form-label">
            Email or Telegram
            <input
              name="contact"
              autoCapitalize="none"
              className="form-input"
              maxLength={240}
              required
            />
          </label>
          <label className="form-label">
            Sticker type
            <select name="stickerType" className="form-input">
              <option>Kiss-cut</option>
              <option>Die-cut</option>
              {custom && <option>Holographic</option>}
              <option>Specialty</option>
            </select>
          </label>
          {custom && (
            <label className="form-label">
              Quantity
              <input
                type="number"
                min={1}
                max={100000}
                required
                inputMode="numeric"
                name="quantity"
                defaultValue={quantity}
                className="form-input"
              />
            </label>
          )}
          <label className="form-label">
            Size
            <select name="size" className="form-input">
              <option>2 in</option>
              <option>3 in</option>
              <option>4 in</option>
              <option>Custom</option>
            </select>
          </label>
        </div>
        <label className="form-label">
          Project notes
          <textarea
            name="notes"
            maxLength={custom ? 4000 : 4000 - specs.length - 1}
            className="form-input min-h-32"
          />
        </label>
        <button className="site-cta justify-self-start disabled:opacity-60" type="submit">
          Request quote
        </button>
      </fieldset>
      <p role="status" className="mt-2 text-slate-300">
        {status}
      </p>
    </form>
  );
}
