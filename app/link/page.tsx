"use client";

import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import {
  buildSolanaVerificationMessage,
  buildEthereumVerificationMessage,
} from "@/shared/messages";
import bs58 from "bs58";
import { SolanaWalletContextProvider } from "@/components/solana/solana-wallet-provider";
import { useWallet } from "@solana/wallet-adapter-react";
import { WalletMultiButton } from "@solana/wallet-adapter-react-ui";

declare global {
  interface Window {
    ethereum?: any;
  }
}

// ---- INNER PAGE (avec access wallet-adapter) ----

function LinkPageInner() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token");

  const { publicKey, signMessage } = useWallet();

  const [solAddress, setSolAddress] = useState<string | null>(null);
  const [ethAddress, setEthAddress] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [loadingSol, setLoadingSol] = useState(false);
  const [loadingEth, setLoadingEth] = useState(false);

  // Charger les wallets déjà liés (DB) via le token
  useEffect(() => {
    if (!token) return;

    const load = async () => {
      try {
        const res = await fetch(
          `/api/link/me?token=${encodeURIComponent(token)}`
        );
        const data = await res.json();
        if (res.ok) {
          if (data.solAddress) setSolAddress(data.solAddress);
          if (data.ethAddress) setEthAddress(data.ethAddress);
        } else {
          setStatus(data.error ?? "Erreur en récupérant les wallets.");
        }
      } catch (e: any) {
        setStatus(`Erreur réseau: ${e?.message ?? "inconnue"}`);
      }
    };

    load();
  }, [token]);

  // Si pas de token → lien direct ouvert sans bouton Discord
  if (!token) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-50">
        <p>Token invalide. Ouvre le lien depuis le bouton Discord.</p>
      </main>
    );
  }

  // ---- SOLANA : signer & sauvegarder avec wallet-adapter ----

  const handleSaveSol = async () => {
    if (!token) return;
    if (!publicKey || !signMessage) {
      setStatus(
        "Connecte un wallet Solana via le bouton au-dessus avant de signer."
      );
      return;
    }

    try {
      setLoadingSol(true);
      setStatus(null);

      const address = publicKey.toBase58();
      const message = buildSolanaVerificationMessage(token, address);
      const encoded = new TextEncoder().encode(message);

      const sigBytes = await signMessage(encoded);
      const signature = bs58.encode(sigBytes);

      const res = await fetch("/api/link/sol", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, solAddress: address, signature }),
      });

      const data = await res.json();
      if (res.ok) {
        setSolAddress(address);
        setStatus("Adresse Solana vérifiée et enregistrée ✅");
      } else {
        setStatus(data.error ?? "Erreur côté serveur (Solana).");
      }
    } catch (e: any) {
      setStatus(`Erreur signature Solana: ${e?.message ?? "inconnue"}`);
    } finally {
      setLoadingSol(false);
    }
  };

  const handleUnlinkSol = async () => {
    if (!token) return;
    const res = await fetch("/api/link/sol/unlink", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const data = await res.json();
    if (res.ok) {
      setSolAddress(null);
      setStatus("Wallet Solana supprimé ✅");
    } else {
      setStatus(data.error ?? "Erreur lors de la suppression Solana.");
    }
  };

  // ---- ETHEREUM : Metamask & co inchangé ----

  const handleConnectEth = async () => {
    try {
      const eth = window.ethereum;
      if (!eth) {
        setStatus("Aucun wallet EVM détecté (Metamask, Brave, etc.)");
        return;
      }

      const accounts: string[] = await eth.request({
        method: "eth_requestAccounts",
      });

      if (!accounts || accounts.length === 0) {
        setStatus("Aucun compte Ethereum retourné");
        return;
      }

      setEthAddress(accounts[0]);
      setStatus(`Wallet Ethereum connecté : ${accounts[0]}`);
    } catch (e: any) {
      setStatus(`Erreur connexion Ethereum: ${e?.message ?? "inconnue"}`);
    }
  };

  const handleSaveEth = async () => {
    if (!ethAddress || !token) return;
    try {
      setLoadingEth(true);
      setStatus(null);

      const eth = window.ethereum;
      if (!eth) {
        setStatus("Aucun wallet EVM détecté pour signer le message.");
        return;
      }

      const message = buildEthereumVerificationMessage(token, ethAddress);

      const signature: string = await eth.request({
        method: "personal_sign",
        params: [message, ethAddress],
      });

      const res = await fetch("/api/link/eth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, ethAddress, signature }),
      });

      const data = await res.json();
      if (res.ok) {
        setStatus("Adresse Ethereum vérifiée et enregistrée ✅");
      } else {
        setStatus(data.error ?? "Erreur côté serveur (Ethereum).");
      }
    } catch (e: any) {
      setStatus(`Erreur signature Ethereum: ${e?.message ?? "inconnue"}`);
    } finally {
      setLoadingEth(false);
    }
  };

  const handleUnlinkEth = async () => {
    if (!token) return;
    const res = await fetch("/api/link/eth/unlink", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    });
    const data = await res.json();
    if (res.ok) {
      setEthAddress(null);
      setStatus("Wallet Ethereum supprimé ✅");
    } else {
      setStatus(data.error ?? "Erreur lors de la suppression Ethereum.");
    }
  };

  const linkedSolDisplay =
    solAddress ?? (publicKey ? publicKey.toBase58() : null);

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-950 text-slate-50">
      <div className="w-full max-w-2xl px-4 py-10 flex flex-col gap-6">
        <h1 className="text-2xl font-semibold text-center">
          Lier et vérifier tes wallets
        </h1>

        <p className="text-sm text-center text-slate-400">
          Ce lien est lié à ton compte Discord. Connecte tes wallets, signe le
          message, puis retourne sur Discord pour vérifier tes rôles.
        </p>

        <div className="grid gap-4 md:grid-cols-2">
          {/* SOLANA CARD */}
          <div className="border border-slate-800 rounded-xl p-4 bg-slate-900/60 shadow-sm flex flex-col gap-3">
            <div>
              <h2 className="font-medium mb-1">Wallet Solana</h2>
              <p className="text-xs text-slate-400">
                Connecte Phantom, Solflare, Backpack, etc.
              </p>
            </div>

            {/* Bouton wallet-adapter (ouvre la modale, choix du wallet, etc.) */}
            <WalletMultiButton className="!w-full !justify-center !bg-slate-800 !border !border-slate-600" />

            {linkedSolDisplay ? (
              <div className="mt-1 text-xs break-all bg-slate-900 border border-slate-800 rounded-md px-2 py-1">
                <span className="text-slate-400">Adresse liée :</span>{" "}
                <span className="font-mono">{linkedSolDisplay}</span>
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Aucun wallet Solana lié pour le moment.
              </p>
            )}

            <div className="mt-2 flex flex-col gap-2">
              <button
                className="border border-emerald-500/70 hover:border-emerald-400 bg-emerald-500/10 px-3 py-2 rounded-md text-sm w-full disabled:opacity-60"
                onClick={handleSaveSol}
                disabled={!publicKey || loadingSol}
              >
                {loadingSol
                  ? "Signature & sauvegarde…"
                  : "Signer et sauvegarder Solana"}
              </button>

              {solAddress && (
                <button
                  className="border border-red-500/70 hover:border-red-400 bg-red-500/5 px-3 py-2 rounded-md text-xs w-full text-red-300 disabled:opacity-60"
                  onClick={handleUnlinkSol}
                  disabled={loadingSol}
                >
                  Supprimer ce wallet Solana (mapping Discord)
                </button>
              )}
            </div>
          </div>

          {/* ETHEREUM CARD */}
          <div className="border border-slate-800 rounded-xl p-4 bg-slate-900/60 shadow-sm flex flex-col gap-3">
            <div>
              <h2 className="font-medium mb-1">Wallet Ethereum</h2>
              <p className="text-xs text-slate-400">
                Utilise Metamask, Brave, Coinbase Wallet, etc.
              </p>
            </div>

            <button
              className="border border-slate-700 hover:border-slate-500 px-3 py-2 rounded-md text-sm w-full"
              onClick={handleConnectEth}
              disabled={loadingEth}
            >
              {ethAddress
                ? "Reconnecter un wallet Ethereum"
                : "Connecter un wallet Ethereum"}
            </button>

            {ethAddress ? (
              <div className="mt-1 text-xs break-all bg-slate-900 border border-slate-800 rounded-md px-2 py-1">
                <span className="text-slate-400">Adresse liée :</span>{" "}
                <span className="font-mono">{ethAddress}</span>
              </div>
            ) : (
              <p className="mt-1 text-xs text-slate-500">
                Aucun wallet Ethereum lié pour le moment.
              </p>
            )}

            <div className="mt-2 flex flex-col gap-2">
              <button
                className="border border-emerald-500/70 hover:border-emerald-400 bg-emerald-500/10 px-3 py-2 rounded-md text-sm w-full disabled:opacity-60"
                onClick={handleSaveEth}
                disabled={!ethAddress || loadingEth}
              >
                {loadingEth
                  ? "Signature & sauvegarde…"
                  : "Signer et sauvegarder Ethereum"}
              </button>

              {ethAddress && (
                <button
                  className="border border-red-500/70 hover:border-red-400 bg-red-500/5 px-3 py-2 rounded-md text-xs w-full text-red-300 disabled:opacity-60"
                  onClick={handleUnlinkEth}
                  disabled={loadingEth}
                >
                  Supprimer ce wallet Ethereum (mapping Discord)
                </button>
              )}
            </div>
          </div>
        </div>

        {status && (
          <p className="mt-2 text-sm max-w-xl mx-auto text-center whitespace-pre-line text-slate-200">
            {status}
          </p>
        )}
      </div>
    </main>
  );
}

// ---- WRAPPER AVEC LE PROVIDER SOLANA ----

export default function LinkPage() {
  return (
    <SolanaWalletContextProvider>
      <LinkPageInner />
    </SolanaWalletContextProvider>
  );
}
