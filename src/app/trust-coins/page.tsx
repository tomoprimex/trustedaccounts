"use client";

import { useState, useEffect, useMemo } from "react";
import { motion } from "framer-motion";
import { DashboardLayout } from "@/components/dashboard/dashboard-layout";
import { Coins, Wallet, ArrowLeft, Sparkles, Check, Copy, Clock, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { getWalletBalance } from "@/lib/supabase/queries";
import {
  TRUST_COIN_TYPES,
  MAJOR_COIN_PRICE_NAIRA,
  MAJOR_COIN_MIN_UNITS,
  STABLE_COIN_PRICE_NAIRA,
  priceTrustCoinOrder,
  type TrustCoinType,
} from "@/lib/trust-coins";

const supabase = createClient();

const COIN_META: Record<TrustCoinType, { label: string; network: string; bulkOnly: boolean }> = {
  USDT: { label: "Tether (USDT)", network: "Solana · TRC20 · ERC20", bulkOnly: false },
  USDC: { label: "USD Coin (USDC)", network: "Solana · ERC20", bulkOnly: false },
  BTC: { label: "Bitcoin (BTC)", network: "Bitcoin network", bulkOnly: true },
  ETH: { label: "Ethereum (ETH)", network: "Ethereum network", bulkOnly: true },
};

const STATUS_STYLE: Record<string, string> = {
  pending: "bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400",
  paid: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-400",
  processing: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-400",
  completed: "bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400",
  failed: "bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400",
  cancelled: "bg-slate-100 text-slate-600 dark:bg-slate-700 dark:text-slate-300",
};

export default function TrustCoinsPage() {
  const router = useRouter();
  const [user, setUser] = useState<any>(null);
  const [coinType, setCoinType] = useState<TrustCoinType>("USDT");
  const [walletAddress, setWalletAddress] = useState("");
  const [amount, setAmount] = useState("");
  const [orders, setOrders] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [paying, setPaying] = useState<"ercas" | "paystack" | "wallet" | null>(null);
  const [walletBalance, setWalletBalance] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    async function load() {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      setUser(authUser);
      if (!authUser) return;
      const { data } = await supabase
        .from("trust_coin_orders")
        .select("id, coin_type, amount, wallet_address, amount_kobo, status, created_at")
        .eq("user_id", authUser.id)
        .order("created_at", { ascending: false })
        .limit(10);
      setOrders(data ?? []);
      try {
        const wallet = await getWalletBalance(authUser.id);
        setWalletBalance(wallet.balance_cents);
      } catch {
        // balance display is optional
      }
    }
    load();
  }, []);

  const parsedAmount = Number(amount);
  const price = useMemo(() => {
    if (!amount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return null;
    try {
      return priceTrustCoinOrder(coinType, parsedAmount);
    } catch {
      return null;
    }
  }, [coinType, amount, parsedAmount]);

  const priceError = useMemo(() => {
    if (!amount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) return "";
    const isMajor = coinType === "BTC" || coinType === "ETH";
    if (isMajor && parsedAmount < MAJOR_COIN_MIN_UNITS) {
      return `Minimum order is ${MAJOR_COIN_MIN_UNITS} ${coinType} (bulk purchases only)`;
    }
    return "";
  }, [coinType, amount, parsedAmount]);

  const unitPrice = coinType === "BTC" || coinType === "ETH" ? MAJOR_COIN_PRICE_NAIRA : STABLE_COIN_PRICE_NAIRA;

  const handlePay = async (provider: "ercas" | "paystack") => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (!price) {
      setError(priceError || "Enter a valid amount");
      return;
    }
    if (walletAddress.trim().length < 20) {
      setError("Enter a valid destination wallet address");
      return;
    }

    setPaying(provider);
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/checkout", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          type: "trust_coin",
          provider,
          coinType,
          amount: parsedAmount,
          walletAddress: walletAddress.trim(),
        }),
      });
      const data = await res.json();
      if (data.checkoutUrl) {
        window.location.href = data.checkoutUrl;
      } else {
        setError(data.error || "Could not start payment");
        setPaying(null);
      }
    } catch {
      setError("Something went wrong. Please try again.");
      setPaying(null);
    }
  };

  const handleWalletPay = async () => {
    if (!user) {
      router.push("/login");
      return;
    }
    if (!price) {
      setError(priceError || "Enter a valid amount");
      return;
    }
    if (walletAddress.trim().length < 20) {
      setError("Enter a valid destination wallet address");
      return;
    }
    if (walletBalance < price.amountKobo) {
      setError("Insufficient wallet balance — top up your wallet or use a payment method below");
      return;
    }

    setPaying("wallet");
    setError("");
    try {
      const { data: { session } } = await supabase.auth.getSession();
      const res = await fetch("/api/trust-coins/wallet", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(session?.access_token ? { Authorization: `Bearer ${session.access_token}` } : {}),
        },
        body: JSON.stringify({
          coinType,
          amount: parsedAmount,
          walletAddress: walletAddress.trim(),
        }),
      });
      const data = await res.json();
      if (data.success) {
        // Refresh balance + orders
        const wallet = await getWalletBalance(user.id);
        setWalletBalance(wallet.balance_cents);
        const { data: fresh } = await supabase
          .from("trust_coin_orders")
          .select("id, coin_type, amount, wallet_address, amount_kobo, status, created_at")
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(10);
        setOrders(fresh ?? []);
        setAmount("");
        setWalletAddress("");
        setError("");
      } else {
        setError(data.error || "Payment failed");
      }
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setPaying(null);
    }
  };

  const copyAddress = (addr: string) => {
    navigator.clipboard.writeText(addr);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <DashboardLayout>
      <div className="space-y-4 px-2 sm:px-4">
        {/* Header */}
        <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
          <div className="flex items-center gap-2 mb-1">
            <button
              onClick={() => router.push("/marketplace")}
              className="p-1.5 bg-gradient-to-br from-blue-600 to-blue-600 rounded-lg"
            >
              <ArrowLeft size={14} className="text-white" />
            </button>
            <div className="p-1.5 bg-gradient-to-br from-amber-500 to-orange-600 rounded-lg">
              <Coins size={14} className="text-white" />
            </div>
            <h1 className="text-xl font-bold bg-gradient-to-r from-blue-600 to-blue-600 bg-clip-text text-transparent dark:from-blue-400 dark:to-blue-500">
              Trust Coins
            </h1>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">Buy crypto with Naira — we send real tokens to your wallet</p>
        </motion.div>

        {/* Liquidity banner */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.05 }}
          className="relative"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-amber-500/15 to-orange-600/15 rounded-xl blur-md" />
          <div className="relative bg-white/80 backdrop-blur-xl rounded-xl p-4 border-2 border-amber-500/30 dark:bg-slate-800/80 dark:border-amber-500/30 shadow-sm text-center">
            <p className="text-2xl font-extrabold text-slate-900 dark:text-white">$10M+</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">Available liquidity — instant fulfilment after payment</p>
          </div>
        </motion.div>

        {/* Order form */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="relative"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-blue-600/10 to-blue-600/10 rounded-xl blur-md dark:from-blue-500/10 dark:to-blue-600/10" />
          <div className="relative bg-white/80 backdrop-blur-xl rounded-xl p-4 border-2 border-blue-600/20 dark:bg-slate-800/80 dark:border-blue-500/30 shadow-sm space-y-3">
            <h2 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles size={14} className="text-amber-500" />
              Buy Trust Coins
            </h2>

            {/* Coin selector */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">Coin</label>
              <div className="grid grid-cols-4 gap-2">
                {TRUST_COIN_TYPES.map((coin) => (
                  <button
                    key={coin}
                    type="button"
                    onClick={() => { setCoinType(coin); setAmount(""); }}
                    className={`px-2 py-2.5 rounded-lg border-2 text-xs font-bold transition-all ${
                      coinType === coin
                        ? "border-amber-500 bg-amber-50 text-amber-700 dark:border-amber-400 dark:bg-amber-900/30 dark:text-amber-300"
                        : "border-slate-200 text-slate-600 hover:border-amber-500/50 dark:border-slate-700 dark:text-slate-300"
                    }`}
                  >
                    {coin}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-[10px] text-slate-400 dark:text-slate-500">
                {COIN_META[coinType].label} · {COIN_META[coinType].network}
                {COIN_META[coinType].bulkOnly && ` · Bulk only (min ${MAJOR_COIN_MIN_UNITS})`}
              </p>
            </div>

            {/* Destination wallet */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Destination Wallet Address
              </label>
              <div className="relative">
                <Wallet size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={walletAddress}
                  onChange={(e) => setWalletAddress(e.target.value)}
                  placeholder="Solana wallet address"
                  className="w-full pl-9 pr-3 py-2.5 bg-white/50 backdrop-blur border-2 border-blue-600/20 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600/20 focus:border-blue-600 transition-all dark:bg-slate-700/50 dark:text-white dark:border-blue-500/30 dark:placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Amount */}
            <div>
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                Amount ({coinType})
              </label>
              <input
                type="number"
                min="0"
                step={coinType === "BTC" || coinType === "ETH" ? "0.1" : "1"}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder={coinType === "BTC" || coinType === "ETH" ? `Min ${MAJOR_COIN_MIN_UNITS}` : "e.g. 100"}
                className="w-full px-3 py-2.5 bg-white/50 backdrop-blur border-2 border-blue-600/20 rounded-lg text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-1 focus:ring-blue-600/20 focus:border-blue-600 transition-all dark:bg-slate-700/50 dark:text-white dark:border-blue-500/30 dark:placeholder:text-slate-500"
              />
              {priceError && <p className="mt-1 text-[10px] text-red-500">{priceError}</p>}
            </div>

            {/* Payment amount */}
            <div className="bg-slate-50 dark:bg-slate-900/40 rounded-lg p-3 border border-slate-200 dark:border-slate-700">
              <div className="flex justify-between items-center">
                <span className="text-xs text-slate-500 dark:text-slate-400">You pay</span>
                <span className="text-lg font-extrabold text-slate-900 dark:text-white">
                  {price ? `₦${price.naira.toLocaleString()}` : "—"}
                </span>
              </div>
              <p className="mt-0.5 text-[10px] text-slate-400 dark:text-slate-500 text-right">
                {amount && Number(amount) > 0
                  ? `₦${unitPrice.toLocaleString()} per ${coinType}${(coinType === "BTC" || coinType === "ETH") ? " (bulk)" : ""}`
                  : "Price calculated automatically"}
              </p>
            </div>

            {error && <p className="text-xs text-red-500">{error}</p>}

            {/* Pay buttons */}
            <button
              onClick={handleWalletPay}
              disabled={paying !== null || !price || walletBalance < (price?.amountKobo ?? Infinity)}
              className="w-full flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-700 text-white text-xs font-bold shadow-lg shadow-purple-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {paying === "wallet" ? <Loader2 size={14} className="animate-spin" /> : <Wallet size={14} />}
              {paying === "wallet"
                ? "Processing…"
                : `Pay with Wallet${walletBalance > 0 ? ` · ₦${(walletBalance / 100).toLocaleString()}` : ""}`}
            </button>
            {walletBalance > 0 && price && walletBalance < price.amountKobo && (
              <p className="text-[10px] text-amber-600 dark:text-amber-400 -mt-1 text-center">
                Balance ₦{(walletBalance / 100).toLocaleString()} — need ₦{price.naira.toLocaleString()}
              </p>
            )}
            <div className="grid grid-cols-2 gap-2">
              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={() => handlePay("ercas")}
                disabled={paying !== null || !price}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-purple-600 to-purple-700 text-white text-xs font-bold shadow-lg shadow-purple-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {paying === "ercas" ? <Loader2 size={14} className="animate-spin" /> : <Coins size={14} />}
                {paying === "ercas" ? "Redirecting…" : "Pay with Ercas Pay"}
              </motion.button>
              <motion.button
                whileTap={{ scale: 0.98 }}
                onClick={() => handlePay("paystack")}
                disabled={paying !== null || !price}
                className="flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-green-600 to-green-700 text-white text-xs font-bold shadow-lg shadow-green-500/25 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {paying === "paystack" ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                {paying === "paystack" ? "Redirecting…" : "Pay with Paystack"}
              </motion.button>
            </div>
            <p className="text-[10px] text-slate-400 dark:text-slate-500 text-center">
              After payment we send the real tokens to your wallet — usually within minutes.
            </p>
          </div>
        </motion.div>

        {/* Recent orders */}
        {orders.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.15 }}
            className="relative"
          >
            <div className="absolute inset-0 bg-gradient-to-br from-blue-600/10 to-blue-600/10 rounded-xl blur-md dark:from-blue-500/10 dark:to-blue-600/10" />
            <div className="relative bg-white/80 backdrop-blur-xl rounded-xl p-4 border-2 border-blue-600/20 dark:bg-slate-800/80 dark:border-blue-500/30 shadow-sm">
              <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-3 flex items-center gap-2">
                <Clock size={14} className="text-blue-600 dark:text-blue-400" />
                Recent Orders
              </h2>
              <div className="space-y-2">
                {orders.map((order) => (
                  <div
                    key={order.id}
                    className="flex items-center justify-between gap-3 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        {Number(order.amount)} {order.coin_type}
                      </p>
                      <button
                        onClick={() => copyAddress(order.wallet_address)}
                        className="text-[10px] text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 flex items-center gap-1"
                        title={order.wallet_address}
                      >
                        {order.wallet_address.slice(0, 10)}…{order.wallet_address.slice(-6)}
                        {copied ? <Check size={10} className="text-green-500" /> : <Copy size={10} />}
                      </button>
                    </div>
                    <div className="text-right shrink-0">
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold capitalize ${STATUS_STYLE[order.status] ?? STATUS_STYLE.pending}`}>
                        {order.status}
                      </span>
                      <p className="text-[10px] text-slate-400 mt-0.5">
                        ₦{(order.amount_kobo / 100).toLocaleString()}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </motion.div>
        )}
      </div>
    </DashboardLayout>
  );
}
