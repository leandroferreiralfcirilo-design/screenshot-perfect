import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowLeft, Plus, Pencil, Trash2, ShieldCheck, X, ShoppingBag } from "lucide-react";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { getProducts, safeHttps, type Product } from "@/game/data";
import { AuthDialog } from "@/game/AuthDialog";
export const Route = createFileRoute("/admin")({
  head: () => ({
    meta: [
      { title: "Administração — Cyber Survivor" },
      { name: "description", content: "Gerencie os achados da loja secreta de Cyber Survivor." },
      { property: "og:title", content: "Administração — Cyber Survivor" },
      { property: "og:description", content: "Painel protegido de produtos e links de afiliado." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex,nofollow" },
    ],
  }),
  component: Admin,
});
const blank = { name: "", image_url: "", affiliate_url: "", store: "Shopee" };
function Admin() {
  const [userId, setUserId] = useState("");
  const [allowed, setAllowed] = useState(false),
    [auth, setAuth] = useState(false),
    [items, setItems] = useState<Product[]>([]),
    [editing, setEditing] = useState<string | undefined>(undefined),
    [form, setForm] = useState(blank),
    [opened, setOpened] = useState(false),
    [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    async function verifyAdmin() {
      try {
        const { data } = await supabase.auth.getUser();
        const currentUserId = data.user?.id ?? "";
        if (!active) return;
        setUserId(currentUserId);
        if (!currentUserId) {
          setAllowed(false);
          return;
        }
        const result = await supabase.rpc("has_role", { _user_id: currentUserId, _role: "admin" });
        if (active) setAllowed(result.data === true && !result.error);
      } catch {
        if (active) setMessage("Não foi possível verificar o acesso.");
      }
    }
    void verifyAdmin();
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (allowed)
      getProducts()
        .then(setItems)
        .catch(() => setMessage("Não foi possível carregar os produtos."));
  }, [allowed]);
  async function save() {
    if (!allowed || busy) return;
    if (!form.name.trim() || !safeHttps(form.image_url) || !safeHttps(form.affiliate_url)) {
      setMessage("Informe o nome e URLs HTTPS válidas.");
      return;
    }
    setBusy(true);
    try {
      const result = editing
        ? await supabase.from("products").update(form).eq("id", editing)
        : await supabase.from("products").insert(form);
      if (result.error) throw result.error;
      setItems(await getProducts());
      setOpened(false);
      setMessage("Produto salvo.");
    } catch {
      setMessage("Não foi possível salvar o produto.");
    } finally {
      setBusy(false);
    }
  }
  async function remove(p: Product) {
    if (!window.confirm(`Remover ${p.name}?`)) return;
    const { error } = await supabase.from("products").delete().eq("id", p.id);
    if (error) setMessage("Não foi possível remover.");
    else setItems(await getProducts());
  }
  return (
    <div className="app-shell">
      <header className="topbar">
        <Link to="/" className="flex items-center gap-2 text-primary">
          <ArrowLeft size={18} />
          CYBER SURVIVOR
        </Link>
        <span className="flex gap-2 text-muted-foreground">
          <ShieldCheck size={18} />
          ADMINISTRAÇÃO
        </span>
      </header>
      <main className="content">
        <div className="section-head">
          <h2>Produtos da loja secreta</h2>
          {allowed && (
            <Button
              variant="neon"
              onClick={() => {
                setEditing(undefined);
                setForm(blank);
                setOpened(true);
              }}
            >
              <Plus />
              Novo produto
            </Button>
          )}
        </div>
        {allowed ? (
          <>
            {items.length ? (
              <div className="products">
                {items.map((p) => (
                  <article className="product" key={p.id}>
                    <img src={p.image_url} alt={p.name} />
                    <p className="store">{p.store}</p>
                    <h3>{p.name}</h3>
                    <div className="flex gap-2">
                      <Button
                        variant="panel"
                        onClick={() => {
                          setEditing(p.id);
                          setForm({
                            name: p.name,
                            image_url: p.image_url,
                            affiliate_url: p.affiliate_url,
                            store: p.store,
                          });
                          setOpened(true);
                        }}
                      >
                        <Pencil />
                        Editar
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Remover ${p.name}`}
                        onClick={() => remove(p)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="empty-shop">
                <ShoppingBag className="text-primary size-10" />
                <h2>Seu catálogo começa aqui</h2>
                <p>Cadastre seu primeiro achado quando quiser.</p>
              </div>
            )}
          </>
        ) : (
          <div className="empty-shop">
            <ShieldCheck className="text-primary size-10" />
            <h2>Acesso restrito ao administrador</h2>
            <p>
              {userId
                ? "Esta conta não tem permissão para gerenciar produtos."
                : "Entre com sua conta autorizada para gerenciar o catálogo."}
            </p>
            {!userId && (
              <Button variant="neon" onClick={() => setAuth(true)}>
                Entrar na conta
              </Button>
            )}
          </div>
        )}
        {message && (
          <p role="status" className="mt-5">
            {message}
          </p>
        )}
      </main>
      {auth && <AuthDialog close={() => setAuth(false)} />}{" "}
      {opened && (
        <div className="modal-shade">
          <section
            className="game-modal"
            role="dialog"
            aria-label="Cadastrar produto"
            aria-modal="true"
          >
            <Button
              variant="ghost"
              size="icon"
              className="modal-close"
              aria-label="Fechar"
              onClick={() => setOpened(false)}
            >
              <X />
            </Button>
            <h2>{editing ? "Editar produto" : "Novo produto"}</h2>
            <label className="form-field">
              Nome do produto
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </label>
            <label className="form-field">
              URL da imagem
              <input
                type="url"
                value={form.image_url}
                onChange={(e) => setForm({ ...form, image_url: e.target.value })}
              />
            </label>
            <label className="form-field">
              Link de afiliado
              <input
                type="url"
                value={form.affiliate_url}
                onChange={(e) => setForm({ ...form, affiliate_url: e.target.value })}
              />
            </label>
            <label className="form-field">
              Loja
              <select
                value={form.store}
                onChange={(e) => setForm({ ...form, store: e.target.value })}
              >
                <option>Shopee</option>
                <option>Mercado Livre</option>
                <option>TikTok Shop</option>
              </select>
            </label>
            <Button variant="launch" className="w-full" disabled={busy} onClick={save}>
              {busy ? "Salvando…" : "Salvar produto"}
            </Button>
            {message && <p className="error-message">{message}</p>}
          </section>
        </div>
      )}
    </div>
  );
}
