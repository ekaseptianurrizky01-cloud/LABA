"use client";

import { useState } from "react";
import { PLAN_DEFINITIONS } from "../domain/plans";
import { shortDate, type State } from "../types";

export default function OutletsStaff({
  state,
  execute,
}: {
  state: State;
  execute: (
    body: Record<string, unknown>,
    customMsg?: string,
  ) => Promise<boolean>;
}) {
  const def = PLAN_DEFINITIONS[state.settings.plan];
  const [resetId, setResetId] = useState<number | null>(null);

  return (
    <div className="grid-2">
      <section className="panel">
        <div className="section-head">
          <h2>Outlet Usaha</h2>
          <span className="badge badge-business tabular">
            {state.outlets.length} / {def.maxOutlets}
          </span>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            if (
              await execute({
                action: "outlet_create",
                name: f.get("name"),
                address: f.get("address"),
              })
            ) {
              form.reset();
            }
          }}
        >
          <label>
            Nama outlet baru
            <input name="name" required placeholder="mis. Cabang Kemang" />
          </label>
          <label>
            Alamat (opsional)
            <input name="address" placeholder="Jl. Kemang Raya No. 12" />
          </label>
          <button className="primary">Tambah Outlet</button>
        </form>

        <div style={{ marginTop: 18 }}>
          {state.outlets.map((o) => (
            <div className="cart-line" key={o.id}>
              <div>
                <b>{o.name}</b>
                <small>{o.address || "Outlet aktif"}</small>
              </div>
              {o.is_default ? (
                <span className="badge badge-pro">Utama</span>
              ) : (
                <span className="badge">Cabang</span>
              )}
            </div>
          ))}
        </div>
      </section>

      <section className="panel">
        <div className="section-head">
          <h2>Akun Pegawai / Kasir</h2>
          <span className="badge badge-business tabular">
            {state.staff.length} / {def.maxStaff}
          </span>
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const f = new FormData(form);
            if (
              await execute({
                action: "staff_create",
                displayName: f.get("displayName"),
                username: f.get("username"),
                password: f.get("password"),
              })
            ) {
              form.reset();
            }
          }}
        >
          <label>
            Nama kasir
            <input name="displayName" required placeholder="Siti Rahma" />
          </label>
          <div className="form-grid-2">
            <label>
              Username login kasir
              <input name="username" required placeholder="kasirsiti" />
            </label>
            <label>
              Password awal
              <input name="password" type="password" minLength={6} required />
            </label>
          </div>
          <button className="primary">Buat Akun Kasir</button>
        </form>

        <div style={{ marginTop: 18 }}>
          {state.staff.map((m) => (
            <div
              key={m.id}
              style={{
                borderBottom: "1px solid var(--border)",
                padding: "11px 0",
              }}
            >
              <div
                className="cart-line"
                style={{ borderBottom: 0, padding: 0 }}
              >
                <div>
                  <div
                    style={{ display: "flex", alignItems: "center", gap: 6 }}
                  >
                    <b>{m.display_name}</b>
                    {m.role !== "owner" && (
                      <span
                        className={`badge ${m.is_active ? "badge-pro" : "badge-danger"}`}
                      >
                        {m.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    )}
                  </div>
                  <small className="mono">
                    {m.username} · {m.role === "owner" ? "Pemilik" : "Kasir"} ·
                    Masuk: {shortDate(m.last_login_at)}
                  </small>
                </div>
                {m.role === "owner" ? (
                  <span className="badge badge-pro">Pemilik</span>
                ) : (
                  <div className="row-actions">
                    <button
                      type="button"
                      className="sm ghost"
                      onClick={() => setResetId(resetId === m.id ? null : m.id)}
                    >
                      Reset PW
                    </button>
                    <button
                      type="button"
                      className="sm"
                      onClick={() =>
                        execute({ action: "staff_toggle", userId: m.id })
                      }
                    >
                      {m.is_active ? "Nonaktifkan" : "Aktifkan"}
                    </button>
                  </div>
                )}
              </div>
              {resetId === m.id && (
                <form
                  className="row-actions"
                  style={{ marginTop: 8 }}
                  onSubmit={async (e) => {
                    e.preventDefault();
                    const form = e.currentTarget;
                    const f = new FormData(form);
                    const ok = await execute(
                      {
                        action: "staff_reset_password",
                        userId: m.id,
                        newPassword: f.get("newPassword"),
                      },
                      `Password kasir ${m.username} berhasil direset!`,
                    );
                    if (ok) {
                      form.reset();
                      setResetId(null);
                    }
                  }}
                >
                  <input
                    name="newPassword"
                    type="text"
                    minLength={6}
                    required
                    placeholder="Password baru kasir (min. 6 karakter)"
                    style={{ flex: 1, minWidth: 160 }}
                  />
                  <button className="sm primary">Simpan PW</button>
                </form>
              )}
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
