import { useEffect, useMemo, useState } from "react";
import api, { formatApiErrorDetail } from "../../lib/api";
import { Button } from "../ui/button";
import { Switch } from "../ui/switch";
import {
    Loader2, Plus, Pencil, Trash2, Package, ChevronUp, ChevronDown,
    GripVertical, RotateCcw, ChevronLeft, ChevronRight, Layers,
} from "lucide-react";
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "../ui/alert-dialog";
import { toast } from "sonner";
import ProductDialog from "./ProductDialog";

export default function ProductManager({ onChange }) {
    const [products, setProducts] = useState([]);
    const [categories, setCategories] = useState([]);
    const [loading, setLoading] = useState(true);
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [dirty, setDirty] = useState(false);
    const [catDirty, setCatDirty] = useState(false);
    const [savingOrder, setSavingOrder] = useState(false);
    const [savingCatOrder, setSavingCatOrder] = useState(false);
    const [togglingId, setTogglingId] = useState(null);

    const load = async () => {
        setLoading(true);
        try {
            const [prodRes, catRes] = await Promise.all([
                api.get("/products"),
                api.get("/categories"),
            ]);
            setProducts(prodRes.data);
            setCategories(catRes.data);
            setDirty(false);
            setCatDirty(false);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        load();
    }, []);

    const openCreate = () => {
        setEditing(null);
        setDialogOpen(true);
    };

    const openEdit = (p) => {
        setEditing(p);
        setDialogOpen(true);
    };

    const handleSaved = () => {
        load();
        onChange?.();
    };

    const confirmDelete = async () => {
        if (!deleteTarget) return;
        try {
            await api.delete(`/admin/products/${deleteTarget.id}`);
            toast.success(`تم حذف ${deleteTarget.name}`);
            setDeleteTarget(null);
            load();
            onChange?.();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        }
    };

    /** Group products by category, using the admin-defined category order. */
    const grouped = useMemo(() => {
        const byCat = new Map();
        for (const p of products) {
            if (!byCat.has(p.category)) byCat.set(p.category, []);
            byCat.get(p.category).push(p);
        }
        // Order categories according to `categories` array
        const ordered = [];
        for (const c of categories) {
            if (byCat.has(c)) {
                ordered.push([c, byCat.get(c)]);
                byCat.delete(c);
            }
        }
        // Append any leftover categories (shouldn't happen normally)
        for (const [c, items] of byCat) ordered.push([c, items]);
        return ordered;
    }, [products, categories]);

    /** Move product up/down within its category. */
    const move = (id, direction) => {
        setProducts((prev) => {
            const next = [...prev];
            const idx = next.findIndex((p) => p.id === id);
            if (idx < 0) return prev;
            const product = next[idx];
            const sameCatIndexes = next
                .map((p, i) => (p.category === product.category ? i : -1))
                .filter((i) => i >= 0);
            const posInCat = sameCatIndexes.indexOf(idx);
            const targetPosInCat = direction === "up" ? posInCat - 1 : posInCat + 1;
            if (targetPosInCat < 0 || targetPosInCat >= sameCatIndexes.length) return prev;
            const targetIdx = sameCatIndexes[targetPosInCat];
            [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
            return next;
        });
        setDirty(true);
    };

    /** Move a category left/right in the display order. */
    const moveCategory = (cat, direction) => {
        setCategories((prev) => {
            const idx = prev.indexOf(cat);
            if (idx < 0) return prev;
            const target = direction === "left" ? idx - 1 : idx + 1;
            if (target < 0 || target >= prev.length) return prev;
            const next = [...prev];
            [next[idx], next[target]] = [next[target], next[idx]];
            return next;
        });
        setCatDirty(true);
    };

    const saveOrder = async () => {
        setSavingOrder(true);
        try {
            await api.put("/admin/products/reorder", {
                ids: products.map((p) => p.id),
            });
            toast.success("تم حفظ ترتيب المنتجات");
            setDirty(false);
            onChange?.();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setSavingOrder(false);
        }
    };

    const saveCategoryOrder = async () => {
        setSavingCatOrder(true);
        try {
            await api.put("/admin/categories/order", { order: categories });
            toast.success("تم حفظ ترتيب الفئات");
            setCatDirty(false);
            onChange?.();
        } catch (e) {
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setSavingCatOrder(false);
        }
    };

    const toggleAvailability = async (p) => {
        setTogglingId(p.id);
        const newValue = !p.is_available;
        // Optimistic update
        setProducts((prev) =>
            prev.map((x) => (x.id === p.id ? { ...x, is_available: newValue } : x))
        );
        try {
            await api.patch(`/admin/products/${p.id}/availability`, {
                is_available: newValue,
            });
            toast.success(
                newValue ? `"${p.name}" متوفر دابا` : `"${p.name}" نفذ من المخزون`
            );
            onChange?.();
        } catch (e) {
            // Rollback on error
            setProducts((prev) =>
                prev.map((x) => (x.id === p.id ? { ...x, is_available: !newValue } : x))
            );
            toast.error(formatApiErrorDetail(e.response?.data?.detail));
        } finally {
            setTogglingId(null);
        }
    };

    return (
        <div className="bg-white rounded-3xl border border-orange-100 snacky-card-shadow overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-3 p-5 border-b border-orange-100">
                <div className="flex items-center gap-2">
                    <Package className="h-5 w-5 text-snacky-orange" />
                    <h2 className="text-lg font-black">المنتجات</h2>
                    <span className="text-xs font-bold text-muted-foreground bg-orange-50 rounded-full px-2.5 py-0.5">
                        {products.length}
                    </span>
                </div>
                <div className="flex items-center gap-2">
                    {dirty && (
                        <>
                            <Button
                                data-testid="admin-cancel-reorder"
                                onClick={load}
                                variant="outline"
                                className="rounded-full border-2 border-orange-200 text-snacky-orange hover:bg-orange-50 font-bold h-10 px-4"
                            >
                                <RotateCcw className="h-4 w-4 ml-1" />
                                إلغاء
                            </Button>
                            <Button
                                data-testid="admin-save-order"
                                onClick={saveOrder}
                                disabled={savingOrder}
                                className="rounded-full bg-green-600 hover:bg-green-700 text-white font-bold h-10 px-4"
                            >
                                {savingOrder ? (
                                    <Loader2 className="h-4 w-4 animate-spin ml-1" />
                                ) : null}
                                حفظ الترتيب
                            </Button>
                        </>
                    )}
                    <Button
                        data-testid="admin-add-product-btn"
                        onClick={openCreate}
                        className="rounded-full bg-snacky-orange hover:bg-snacky-orange-dark text-white font-bold h-10 px-4"
                    >
                        <Plus className="h-4 w-4 ml-1" />
                        إضافة منتج
                    </Button>
                </div>
            </div>

            {dirty && (
                <div className="px-5 py-2 bg-yellow-50 border-b border-yellow-200 text-xs font-bold text-yellow-800 flex items-center gap-2">
                    <span>⚠️ عندك تغييرات فالترتيب باقي ما تحفظتش — أضغط "حفظ الترتيب"</span>
                </div>
            )}

            {/* Category reordering bar */}
            {categories.length > 0 && (
                <div className="px-5 py-4 border-b border-orange-100 bg-orange-50/30">
                    <div className="flex items-center justify-between gap-3 mb-2 flex-wrap">
                        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wide text-snacky-orange-dark">
                            <Layers className="h-4 w-4" />
                            ترتيب الفئات فالقائمة
                        </div>
                        {catDirty && (
                            <div className="flex items-center gap-2">
                                <Button
                                    data-testid="admin-cat-cancel"
                                    onClick={load}
                                    variant="outline"
                                    className="rounded-full h-8 px-3 border-2 border-orange-200 text-snacky-orange hover:bg-orange-50 font-bold text-xs"
                                >
                                    <RotateCcw className="h-3 w-3 ml-1" /> إلغاء
                                </Button>
                                <Button
                                    data-testid="admin-cat-save"
                                    onClick={saveCategoryOrder}
                                    disabled={savingCatOrder}
                                    className="rounded-full bg-green-600 hover:bg-green-700 text-white font-bold h-8 px-3 text-xs"
                                >
                                    {savingCatOrder ? <Loader2 className="h-3 w-3 animate-spin ml-1" /> : null}
                                    حفظ ترتيب الفئات
                                </Button>
                            </div>
                        )}
                    </div>
                    <div className="flex flex-wrap gap-2" data-testid="admin-category-order">
                        {categories.map((c, idx) => (
                            <div
                                key={c}
                                data-testid={`admin-cat-chip-${c}`}
                                className="flex items-center gap-1 bg-white border-2 border-orange-200 rounded-full pl-1 pr-3 py-1 shadow-sm"
                            >
                                <button
                                    data-testid={`admin-cat-left-${c}`}
                                    onClick={() => moveCategory(c, "left")}
                                    disabled={idx === 0}
                                    className="h-6 w-6 rounded-full text-snacky-orange hover:bg-orange-50 disabled:opacity-30 flex items-center justify-center"
                                    aria-label="يمين"
                                    title="حركو لليمين"
                                >
                                    <ChevronRight className="h-3.5 w-3.5" strokeWidth={2.5} />
                                </button>
                                <span className="font-bold text-sm text-foreground">{c}</span>
                                <button
                                    data-testid={`admin-cat-right-${c}`}
                                    onClick={() => moveCategory(c, "right")}
                                    disabled={idx === categories.length - 1}
                                    className="h-6 w-6 rounded-full text-snacky-orange hover:bg-orange-50 disabled:opacity-30 flex items-center justify-center"
                                    aria-label="يسار"
                                    title="حركو لليسار"
                                >
                                    <ChevronLeft className="h-3.5 w-3.5" strokeWidth={2.5} />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {loading ? (
                <div className="flex justify-center py-16">
                    <Loader2 className="h-8 w-8 animate-spin text-snacky-orange" />
                </div>
            ) : products.length === 0 ? (
                <div className="text-center py-16 text-muted-foreground">
                    لا توجد منتجات بعد
                </div>
            ) : (
                <div className="divide-y divide-orange-100" data-testid="admin-products-list">
                    {grouped.map(([category, items]) => (
                        <div key={category} className="bg-white">
                            <div className="px-5 py-2 bg-orange-50/60 flex items-center gap-2 text-xs font-black uppercase tracking-wide text-snacky-orange-dark">
                                <span className="h-2 w-2 rounded-full bg-snacky-orange"></span>
                                {category}
                                <span className="text-muted-foreground font-bold">({items.length})</span>
                            </div>
                            {items.map((p, idxInCat) => (
                                <div
                                    key={p.id}
                                    data-testid={`admin-product-row-${p.id}`}
                                    className="px-3 sm:px-5 py-3 hover:bg-orange-50/30 transition-colors flex items-center gap-2 sm:gap-3"
                                >
                                    {/* Order controls */}
                                    <div className="flex flex-col items-center gap-0.5">
                                        <button
                                            data-testid={`admin-product-up-${p.id}`}
                                            onClick={() => move(p.id, "up")}
                                            disabled={idxInCat === 0}
                                            className="h-6 w-6 rounded-md text-snacky-orange hover:bg-orange-100 disabled:opacity-30 disabled:hover:bg-transparent flex items-center justify-center"
                                            aria-label="فوق"
                                            title="حركو للفوق"
                                        >
                                            <ChevronUp className="h-4 w-4" strokeWidth={2.5} />
                                        </button>
                                        <GripVertical className="h-3 w-3 text-muted-foreground/40" />
                                        <button
                                            data-testid={`admin-product-down-${p.id}`}
                                            onClick={() => move(p.id, "down")}
                                            disabled={idxInCat === items.length - 1}
                                            className="h-6 w-6 rounded-md text-snacky-orange hover:bg-orange-100 disabled:opacity-30 disabled:hover:bg-transparent flex items-center justify-center"
                                            aria-label="تحت"
                                            title="حركو لتحت"
                                        >
                                            <ChevronDown className="h-4 w-4" strokeWidth={2.5} />
                                        </button>
                                    </div>

                                    {/* Image + name + description */}
                                    <img
                                        src={p.image_url}
                                        alt={p.name}
                                        className="h-12 w-12 rounded-xl object-cover flex-shrink-0"
                                    />
                                    <div className="flex-1 min-w-0">
                                        <div className="font-bold truncate">{p.name}</div>
                                        <div className="text-xs text-muted-foreground line-clamp-1">
                                            {p.description}
                                        </div>
                                    </div>

                                    {/* Sauce indicator */}
                                    <div className="hidden md:block text-xs">
                                        {p.requires_sauce ? (
                                            <span className="bg-yellow-100 text-yellow-800 font-bold rounded-full px-2 py-0.5">
                                                {p.sauces?.length || 0} صوص
                                            </span>
                                        ) : null}
                                    </div>

                                    {/* Availability toggle */}
                                    <div className="flex flex-col items-center gap-0.5" data-testid={`admin-product-avail-${p.id}`}>
                                        <Switch
                                            data-testid={`admin-product-avail-switch-${p.id}`}
                                            checked={p.is_available !== false}
                                            disabled={togglingId === p.id}
                                            onCheckedChange={() => toggleAvailability(p)}
                                            className="data-[state=checked]:bg-green-600 data-[state=unchecked]:bg-red-500"
                                        />
                                        <span
                                            className={`text-[9px] font-bold ${
                                                p.is_available !== false
                                                    ? "text-green-700"
                                                    : "text-red-600"
                                            }`}
                                        >
                                            {p.is_available !== false ? "متوفر" : "نفذ"}
                                        </span>
                                    </div>

                                    {/* Price */}
                                    <div className="font-black text-snacky-red text-sm sm:text-base whitespace-nowrap">
                                        {p.price} <span className="text-xs">د</span>
                                    </div>

                                    {/* Actions */}
                                    <div className="flex items-center gap-0.5">
                                        <button
                                            data-testid={`admin-edit-product-${p.id}`}
                                            onClick={() => openEdit(p)}
                                            className="h-9 w-9 rounded-full hover:bg-orange-50 text-snacky-orange flex items-center justify-center transition-colors"
                                            aria-label="تعديل"
                                        >
                                            <Pencil className="h-4 w-4" />
                                        </button>
                                        <button
                                            data-testid={`admin-delete-product-${p.id}`}
                                            onClick={() => setDeleteTarget(p)}
                                            className="h-9 w-9 rounded-full hover:bg-red-50 text-snacky-red flex items-center justify-center transition-colors"
                                            aria-label="حذف"
                                        >
                                            <Trash2 className="h-4 w-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    ))}
                </div>
            )}

            <ProductDialog
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                product={editing}
                onSaved={handleSaved}
            />

            <AlertDialog open={!!deleteTarget} onOpenChange={(o) => !o && setDeleteTarget(null)}>
                <AlertDialogContent dir="rtl" data-testid="admin-delete-confirm">
                    <AlertDialogHeader>
                        <AlertDialogTitle className="text-right">
                            حذف المنتج؟
                        </AlertDialogTitle>
                        <AlertDialogDescription className="text-right">
                            هل أنت متأكد من حذف "{deleteTarget?.name}"؟ لا يمكن التراجع عن هذا الإجراء.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter className="gap-2">
                        <AlertDialogCancel className="rounded-full font-bold">
                            إلغاء
                        </AlertDialogCancel>
                        <AlertDialogAction
                            data-testid="admin-delete-confirm-btn"
                            onClick={confirmDelete}
                            className="rounded-full bg-snacky-red hover:bg-red-700 font-bold"
                        >
                            احذف
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    );
}
