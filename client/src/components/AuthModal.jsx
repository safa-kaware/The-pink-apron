import { useState } from "react";
import { toast } from "sonner";
import { ChefHat, X } from "lucide-react";
import { useAuth } from "../AuthContext";
import { inputCls } from "../utils";

export default function AuthModal({ onClose }) {
  const { login, register } = useAuth();
  const [mode, setMode] = useState("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "login") await login({ email, password });
      else await register({ name, email, password });
      toast.success("Welcome to The Pink Apron!");
      onClose();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-stone-900/40 p-4" onClick={onClose}>
      <div className="relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <button onClick={onClose} className="absolute right-4 top-4 rounded-full p-2 text-stone-500 hover:bg-pink-50" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
        <div className="flex flex-col items-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-pink-500 text-white">
            <ChefHat className="h-6 w-6" />
          </span>
          <h2 className="mt-3 font-serif text-2xl font-bold text-pink-600">
            {mode === "login" ? "Welcome back" : "Join the Kitchen"}
          </h2>
        </div>

        <form onSubmit={submit} className="mt-6 space-y-3">
          {mode === "register" && (
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" className={inputCls} required />
          )}
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Email" className={inputCls} required />
          <input
            type="password" value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="Password (6+ characters)" className={inputCls} required minLength={6}
          />
          <button disabled={busy} className="w-full rounded-full bg-pink-500 py-2.5 font-medium text-white hover:bg-pink-600 disabled:opacity-60">
            {busy ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
          </button>
        </form>

        <p className="mt-4 text-center text-sm text-stone-500">
          {mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button onClick={() => setMode(mode === "login" ? "register" : "login")} className="font-medium text-pink-600">
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </div>
    </div>
  );
}