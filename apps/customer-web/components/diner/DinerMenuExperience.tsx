'use client';

import React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTableSession } from '@/hooks/useTableSession';
import { DinerHeader } from '@/components/diner/DinerHeader';
import { ServiceActions } from '@/components/diner/ServiceActions';
import { SearchBar } from '@/components/diner/SearchBar';
import { CategoryFilter } from '@/components/diner/CategoryFilter';
import { MenuItemCard } from '@/components/diner/MenuItemCard';
import { ActiveOrdersCard } from '@/components/diner/ActiveOrdersCard';
import { ItemCustomizerModal } from '@/components/diner/ItemCustomizerModal';
import { RepeatOrCustomizeModal } from '@/components/diner/RepeatOrCustomizeModal';
import { FloatingCartBar } from '@/components/diner/FloatingCartBar';
import { CartOrderModal } from '@/components/diner/CartOrderModal';
import { TableSelectorModal } from '@/components/diner/TableSelectorModal';
import { Toast } from '@/components/ui/Toast';
import { MenuItem } from '@/types/menu';
import { TableOptionApiResponse } from '@/lib/api';

interface DinerMenuExperienceProps {
  restaurantSlug: string;
  signedToken?: string;
  browseOnly?: boolean;
}

/**
 * Shared diner menu view supporting both verified table-session ordering
 * and view-only menu browsing without an active table.
 */
export const DinerMenuExperience: React.FC<DinerMenuExperienceProps> = ({
  restaurantSlug,
  signedToken = '',
  browseOnly = false,
}) => {
  const router = useRouter();

  const {
    restaurantName,
    restaurantPhone,
    tableNumber,
    spaceType,
    sectionName,
    verifiedGuestPhone,
    availableTables,
    isTableSelectorOpen,
    setIsTableSelectorOpen,
    refreshTables,
    canOrder,
    isVerifyingSession,
    categories,
    selectedCategory,
    setSelectedCategory,
    vegOnly,
    setVegOnly,
    searchQuery,
    setSearchQuery,
    filteredMenuItems,
    isLoadingMenu,
    cart,
    totalAmount,
    totalItemsCount,
    cartQuantityByItemId,
    addCustomizedItem,
    updateCartItemQuantity,
    incrementMenuItem,
    decrementMenuItem,
    isCartOpen,
    setIsCartOpen,
    openCart,
    customizingItem,
    setCustomizingItem,
    repeatingItem,
    setRepeatingItem,
    lastRepeatingCartEntry,
    repeatLastCustomization,
    chooseNewCustomization,
    placedOrders,
    isPlacingOrder,
    sendRoomWhatsappOtp,
    verifyRoomWhatsappOtp,
    placeOrder,
    handleCallWaiter,
    handleRequestBill,
    toastMessage,
    triggerToast,
  } = useTableSession({
    restaurantSlug,
    signedToken,
    browseOnly,
  });

  const handleSelectTable = async (table: TableOptionApiResponse) => {
    const isCurrent = Boolean(tableNumber) && table.tableNumber === tableNumber;
    if (isCurrent) {
      setIsTableSelectorOpen(false);
      return;
    }

    if (table.status !== 'VACANT') {
      triggerToast('That table is already occupied. Please select an available table.');
      return;
    }

    const latestTables = await refreshTables();
    const latest = latestTables.find((item) => item.id === table.id);
    if (latest && latest.status !== 'VACANT') {
      triggerToast('That table was just occupied. Please pick another available table.');
      return;
    }

    setIsTableSelectorOpen(false);
    const targetUrl =
      table.qrDeepLinkUrl || `/r/${restaurantSlug}/t/${table.signedToken}`;
    triggerToast(
      `Switched to ${table.type === 'ROOM' ? `Room ${table.tableNumber}` : `Table ${table.tableNumber}`}`
    );
    router.push(targetUrl);
  };

  const spaceLabel =
    spaceType === 'ROOM' ? `Room ${tableNumber}` : `Table ${tableNumber}`;
  const showBrowseNotice = browseOnly || (!isVerifyingSession && !canOrder);

  return (
    <div
      className={`max-w-md mx-auto min-h-screen bg-white flex flex-col relative border-x border-neutral-200/60 shadow-md ${
        canOrder ? 'pb-28' : 'pb-8'
      }`}
    >
      {/* Toast Alert */}
      <Toast message={toastMessage} />

      {/* Brand & Interactive Table/Room Header */}
      <DinerHeader
        tableNumber={tableNumber}
        spaceType={spaceType}
        restaurantName={restaurantName || restaurantSlug}
        sectionName={sectionName}
        browseOnly={browseOnly || !canOrder}
        onChangeTable={() => setIsTableSelectorOpen(true)}
      />

      {/* Service Request Actions vs View-Only Browse Notice */}
      {canOrder ? (
        <>
          <ServiceActions
            spaceType={spaceType}
            restaurantPhone={restaurantPhone}
            onCallWaiter={handleCallWaiter}
            onRequestBill={handleRequestBill}
          />
          <ActiveOrdersCard
            orders={placedOrders}
            onOpenTab={openCart}
          />
        </>
      ) : showBrowseNotice ? (
        <div className="mx-4 mt-3 p-3 rounded-lg bg-amber-50 border border-amber-200 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-amber-900 uppercase tracking-wide">
              {browseOnly ? 'Browse Menu Only' : 'Table Not Verified'}
            </p>
            <p className="text-[11px] text-amber-800 leading-snug">
              Ordering is disabled without an available table selected.
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setIsTableSelectorOpen(true)}
              className="px-2.5 py-1.5 rounded bg-neutral-900 hover:bg-neutral-800 text-white text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              Pick Table
            </button>
            <Link
              href="/"
              className="px-2 py-1.5 rounded border border-amber-300 bg-white hover:bg-amber-100 text-amber-900 text-[10px] font-bold uppercase tracking-wider transition-colors"
            >
              All
            </Link>
          </div>
        </div>
      ) : null}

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
        {isLoadingMenu ? (
          <div className="py-12 text-center text-neutral-400 text-xs">
            Loading live menu...
          </div>
        ) : (
          <>
            {filteredMenuItems.map((item: MenuItem) => (
              <MenuItemCard
                key={item.id}
                item={item}
                cartQuantity={cartQuantityByItemId[item.id] || 0}
                canOrder={canOrder}
                onIncrement={incrementMenuItem}
                onDecrement={decrementMenuItem}
              />
            ))}

            {filteredMenuItems.length === 0 && (
              <div className="py-12 text-center text-neutral-400 text-xs">
                No dishes found matching your selection.
              </div>
            )}
          </>
        )}
      </main>

      {/* Ordering UI is only mounted for verified table sessions */}
      {canOrder && (
        <>
          <FloatingCartBar
            tableNumber={tableNumber}
            spaceType={spaceType}
            itemCount={totalItemsCount}
            totalAmount={totalAmount}
            hasPlacedOrders={placedOrders.length > 0}
            onOpenCart={openCart}
          />

          <ItemCustomizerModal
            item={customizingItem}
            onClose={() => setCustomizingItem(null)}
            onConfirm={addCustomizedItem}
          />

          <RepeatOrCustomizeModal
            item={repeatingItem}
            lastCartEntry={lastRepeatingCartEntry}
            onClose={() => setRepeatingItem(null)}
            onRepeatLast={repeatLastCustomization}
            onChooseNew={chooseNewCustomization}
          />

          <CartOrderModal
            isOpen={isCartOpen}
            tableNumber={tableNumber}
            spaceType={spaceType}
            verifiedGuestPhone={verifiedGuestPhone}
            cartItems={cart}
            placedOrders={placedOrders}
            isPlacingOrder={isPlacingOrder}
            onClose={() => setIsCartOpen(false)}
            onUpdateQuantity={updateCartItemQuantity}
            onSendRoomOtp={sendRoomWhatsappOtp}
            onVerifyRoomOtp={verifyRoomWhatsappOtp}
            onPlaceOrder={placeOrder}
            onPayOnline={() => triggerToast('Redirecting to Razorpay secure checkout...')}
            onPayCash={() => {
              triggerToast(`Cash payment registered! Waiter requested at ${spaceLabel}.`);
              setIsCartOpen(false);
            }}
          />
        </>
      )}

      {/* Table & Room Selector Modal */}
      <TableSelectorModal
        isOpen={isTableSelectorOpen}
        tables={availableTables}
        currentTableNumber={tableNumber}
        isBrowseOnly={browseOnly || !canOrder}
        onClose={() => setIsTableSelectorOpen(false)}
        onSelectTable={handleSelectTable}
      />
    </div>
  );
};
