'use client';

import React from 'react';
import { useRouter } from 'next/navigation';
import { useTableSession } from '@/hooks/useTableSession';
import { DinerHeader } from '@/components/diner/DinerHeader';
import { ServiceActions } from '@/components/diner/ServiceActions';
import { SearchBar } from '@/components/diner/SearchBar';
import { CategoryFilter } from '@/components/diner/CategoryFilter';
import { MenuItemCard } from '@/components/diner/MenuItemCard';
import { ItemCustomizerModal } from '@/components/diner/ItemCustomizerModal';
import { FloatingCartBar } from '@/components/diner/FloatingCartBar';
import { CartOrderModal } from '@/components/diner/CartOrderModal';
import { TableSelectorModal } from '@/components/diner/TableSelectorModal';
import { Toast } from '@/components/ui/Toast';
import { MenuItem } from '@/types/menu';
import { TableOptionApiResponse } from '@/lib/api';

interface DinerTablePageProps {
  params: Promise<{
    restaurantSlug: string;
    signedToken: string;
  }>;
}

export default function DinerTablePage({ params }: DinerTablePageProps) {
  const unwrappedParams = React.use(params);
  const router = useRouter();

  const {
    restaurantName,
    tableNumber,
    spaceType,
    sectionName,
    availableTables,
    isTableSelectorOpen,
    setIsTableSelectorOpen,
    categories,
    selectedCategory,
    setSelectedCategory,
    vegOnly,
    setVegOnly,
    searchQuery,
    setSearchQuery,
    filteredMenuItems,
    cart,
    totalAmount,
    totalItemsCount,
    addToCartDirect,
    addCustomizedItem,
    isCartOpen,
    setIsCartOpen,
    customizingItem,
    setCustomizingItem,
    orderStatus,
    placeOrder,
    handleCallWaiter,
    handleRequestBill,
    toastMessage,
    triggerToast,
  } = useTableSession({
    restaurantSlug: unwrappedParams.restaurantSlug,
    signedToken: unwrappedParams.signedToken,
  });

  const handleSelectTable = (table: TableOptionApiResponse) => {
    setIsTableSelectorOpen(false);
    const targetUrl =
      table.qrDeepLinkUrl ||
      `/r/${unwrappedParams.restaurantSlug}/t/${table.signedToken}`;
    triggerToast(
      `Switched to ${table.type === 'ROOM' ? `Room ${table.tableNumber}` : `Table ${table.tableNumber}`}`
    );
    router.push(targetUrl);
  };

  const spaceLabel =
    spaceType === 'ROOM' ? `Room ${tableNumber}` : `Table ${tableNumber}`;

  return (
    <div className="max-w-md mx-auto min-h-screen bg-white flex flex-col relative pb-28 border-x border-neutral-200/60 shadow-md">
      {/* Toast Alert */}
      <Toast message={toastMessage} />

      {/* Brand & Interactive Table/Room Header */}
      <DinerHeader
        tableNumber={tableNumber}
        spaceType={spaceType}
        restaurantName={restaurantName}
        sectionName={sectionName}
        onChangeTable={() => setIsTableSelectorOpen(true)}
      />

      {/* Service Request Actions (Call Waiter / Bill) */}
      <ServiceActions
        onCallWaiter={handleCallWaiter}
        onRequestBill={handleRequestBill}
      />

      {/* Search Input */}
      <SearchBar
        value={searchQuery}
        onChange={setSearchQuery}
        placeholder="Search dishes, drinks, desserts..."
      />

      {/* Category Pills & Veg-Only Filter */}
      <CategoryFilter
        categories={categories}
        selectedCategory={selectedCategory}
        onSelectCategory={setSelectedCategory}
        vegOnly={vegOnly}
        onToggleVegOnly={() => setVegOnly(!vegOnly)}
      />

      {/* Menu Cards List */}
      <main className="flex-1 px-5 py-3 space-y-3.5">
        {filteredMenuItems.map((item: MenuItem) => (
          <MenuItemCard
            key={item.id}
            item={item}
            onAdd={addToCartDirect}
            onCustomize={setCustomizingItem}
          />
        ))}

        {filteredMenuItems.length === 0 && (
          <div className="py-12 text-center text-neutral-400 text-xs">
            No dishes found matching your selection.
          </div>
        )}
      </main>

      {/* Sticky Floating Cart Indicator */}
      <FloatingCartBar
        tableNumber={tableNumber}
        spaceType={spaceType}
        itemCount={totalItemsCount}
        totalAmount={totalAmount}
        onOpenCart={() => setIsCartOpen(true)}
      />

      {/* Table & Room Selector Modal */}
      <TableSelectorModal
        isOpen={isTableSelectorOpen}
        tables={availableTables}
        currentTableNumber={tableNumber}
        onClose={() => setIsTableSelectorOpen(false)}
        onSelectTable={handleSelectTable}
      />

      {/* Portion & Notes Customization Bottom Sheet */}
      <ItemCustomizerModal
        item={customizingItem}
        onClose={() => setCustomizingItem(null)}
        onConfirm={addCustomizedItem}
      />

      {/* Shared Table Order & Payment Drawer */}
      <CartOrderModal
        isOpen={isCartOpen}
        tableNumber={tableNumber}
        spaceType={spaceType}
        cartItems={cart}
        orderStatus={orderStatus}
        onClose={() => setIsCartOpen(false)}
        onPlaceOrder={placeOrder}
        onPayOnline={() => triggerToast('Redirecting to Razorpay secure checkout...')}
        onPayCash={() => {
          triggerToast(`Cash payment registered! Waiter requested at ${spaceLabel}.`);
          setIsCartOpen(false);
        }}
      />
    </div>
  );
}
