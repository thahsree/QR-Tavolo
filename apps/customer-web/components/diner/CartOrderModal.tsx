import React, { useEffect, useState } from 'react';
import { CartItem, PlacedOrder } from '../../types/menu';
import { OrderLiveTracker } from './OrderLiveTracker';

interface CartOrderModalProps {
  isOpen: boolean;
  tableNumber: string;
  spaceType?: 'TABLE' | 'ROOM';
  verifiedGuestPhone?: string;
  cartItems: CartItem[];
  placedOrders: PlacedOrder[];
  isPlacingOrder?: boolean;
  onClose: () => void;
  onUpdateQuantity?: (cartItemId: string, delta: number) => void;
  onSendRoomOtp?: (phone: string) => Promise<{
    phone: string;
    demoOtp?: string;
    message?: string;
  }>;
  onVerifyRoomOtp?: (phone: string, otp: string) => Promise<string>;
  onPlaceOrder: (overrideVerifiedPhone?: string) => void | Promise<void>;
  onPayOnline: () => void;
  onPayCash: () => void;
}

export const CartOrderModal: React.FC<CartOrderModalProps> = ({
  isOpen,
  tableNumber,
  spaceType = 'TABLE',
  verifiedGuestPhone = '',
  cartItems,
  placedOrders,
  isPlacingOrder = false,
  onClose,
  onUpdateQuantity,
  onSendRoomOtp,
  onVerifyRoomOtp,
  onPlaceOrder,
  onPayOnline,
  onPayCash,
}) => {
  const [phoneInput, setPhoneInput] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [otpSentToPhone, setOtpSentToPhone] = useState('');
  const [demoOtpHint, setDemoOtpHint] = useState('');
  const [otpError, setOtpError] = useState<string | null>(null);
  const [isSendingOtp, setIsSendingOtp] = useState(false);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setOtpError(null);
    if (verifiedGuestPhone) {
      setOtpSentToPhone('');
      setOtpInput('');
      setDemoOtpHint('');
    }
  }, [isOpen, verifiedGuestPhone]);

  if (!isOpen) return null;

  const isRoom = spaceType === 'ROOM';
  const requiresRoomVerification = isRoom && !verifiedGuestPhone;
  const hasOtpSent = Boolean(otpSentToPhone);
  const isBusy = isPlacingOrder || isSendingOtp || isVerifyingOtp;

  const handleRequestOtp = async () => {
    if (!onSendRoomOtp || isBusy) return;
    const cleaned = phoneInput.trim();
    if (!cleaned) {
      setOtpError('Enter your WhatsApp mobile number first.');
      return;
    }

    setOtpError(null);
    setIsSendingOtp(true);
    try {
      const res = await onSendRoomOtp(cleaned);
      setOtpSentToPhone(res.phone || cleaned);
      setDemoOtpHint(res.demoOtp || '');
      setOtpInput('');
    } catch (err: any) {
      setOtpError(err?.message || 'Could not send WhatsApp OTP. Please check the number.');
    } finally {
      setIsSendingOtp(false);
    }
  };

  const handleVerifyAndSendOrder = async () => {
    if (isBusy) return;

    if (!requiresRoomVerification) {
      await onPlaceOrder();
      return;
    }

    if (!hasOtpSent) {
      await handleRequestOtp();
      return;
    }

    if (!onVerifyRoomOtp) return;
    const cleanOtp = otpInput.trim();
    if (!cleanOtp) {
      setOtpError('Enter the OTP sent to your WhatsApp.');
      return;
    }

    setOtpError(null);
    setIsVerifyingOtp(true);
    try {
      const verifiedPhone = await onVerifyRoomOtp(otpSentToPhone || phoneInput.trim(), cleanOtp);
      setOtpSentToPhone('');
      setOtpInput('');
      setDemoOtpHint('');
      await onPlaceOrder(verifiedPhone);
    } catch (err: any) {
      setOtpError(err?.message || 'Invalid OTP code. Please try again.');
    } finally {
      setIsVerifyingOtp(false);
    }
  };

  const spaceLabel = spaceType === 'ROOM' ? `ROOM ${tableNumber}` : `TABLE ${tableNumber}`;

  const draftSubtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const draftGst = Math.round(draftSubtotal * 0.05);
  const draftGrandTotal = draftSubtotal + draftGst;

  const hasDraftItems = cartItems.length > 0;
  const hasPlacedOrders = placedOrders.length > 0;

  const latestActiveOrder =
    placedOrders.find(
      (o) => o.rawStatus !== 'CANCELLED' && o.rawStatus !== 'REJECTED'
    ) || placedOrders[0];

  const sessionRunningTotal = placedOrders.reduce(
    (sum, o) =>
      o.rawStatus !== 'CANCELLED' && o.rawStatus !== 'REJECTED'
        ? sum + o.total
        : sum,
    0
  );

  return (
    <div className="fixed inset-0 bg-neutral-900/60 z-50 flex flex-col justify-end">
      <div className="bg-white rounded-t max-h-[92%] flex flex-col max-w-md mx-auto w-full shadow-2xl">
        {/* Top Header */}
        <div className="px-4 py-3 border-b border-neutral-200 flex items-center justify-between">
          <div>
            <span className="font-bold text-sm text-neutral-900 uppercase tracking-wider">
              {spaceLabel} • {hasDraftItems ? 'NEW ORDER' : 'SHARED TAB'}
            </span>
            <p className="text-[11px] text-neutral-500 font-normal">
              {hasDraftItems
                ? 'Review items below and send to the kitchen'
                : 'Live kitchen order status & table bill'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-neutral-500 hover:text-neutral-900 font-bold text-xs uppercase tracking-wider px-2 py-1"
          >
            ✕ Close
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {/* Draft Cart Items (always independent from already-placed rounds) */}
          {hasDraftItems ? (
            <>
              <div className="border border-neutral-200 rounded p-3 bg-white">
                <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider mb-2">
                  ITEMS TO SEND TO KITCHEN
                </h4>

                <div className="space-y-3 text-xs divide-y divide-neutral-100">
                  {cartItems.map((item) => {
                    const detailText = [
                      item.portion,
                      item.spiceLevel ? `${item.spiceLevel} Spice` : null,
                    ]
                      .filter(Boolean)
                      .join(' • ');

                    return (
                      <div
                        key={item.id}
                        className="pt-2.5 first:pt-0 flex justify-between items-start gap-3"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="font-bold text-neutral-900">
                            {item.menuItem.name}
                          </div>
                          <div className="text-[11px] text-neutral-500 font-normal">
                            {detailText}
                          </div>
                          {item.kitchenNote && (
                            <div className="text-[11px] text-red-600 font-normal mt-0.5">
                              Note: {item.kitchenNote}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-2.5 shrink-0">
                          {onUpdateQuantity ? (
                            <div className="inline-flex items-center rounded border border-[#E11D23] bg-red-50/40 text-[#E11D23] h-7 overflow-hidden">
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, -1)}
                                aria-label={`Decrease ${item.menuItem.name} quantity`}
                                className="w-6 h-full flex items-center justify-center font-bold hover:bg-[#E11D23] hover:text-white transition-colors"
                              >
                                −
                              </button>
                              <span className="w-6 text-center text-[11px] font-extrabold text-neutral-900 tabular-nums">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() => onUpdateQuantity(item.id, 1)}
                                aria-label={`Increase ${item.menuItem.name} quantity`}
                                className="w-6 h-full flex items-center justify-center font-bold hover:bg-[#E11D23] hover:text-white transition-colors"
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <span className="text-[11px] font-bold text-neutral-600">
                              {item.quantity}x
                            </span>
                          )}

                          <span className="font-bold text-neutral-900 tracking-wide min-w-[54px] text-right">
                            ₹{(item.price * item.quantity).toFixed(2)}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border border-neutral-200 rounded p-3 bg-neutral-50 space-y-1.5 text-xs">
                <div className="flex justify-between text-neutral-600 font-normal">
                  <span>New Order Subtotal</span>
                  <span>₹{draftSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-neutral-600 font-normal">
                  <span>GST (5%)</span>
                  <span>₹{draftGst.toFixed(2)}</span>
                </div>
                <div className="border-t border-neutral-200 pt-2 flex justify-between font-bold text-sm text-neutral-900">
                  <span>NEW ORDER TOTAL</span>
                  <span className="tracking-wide">₹{draftGrandTotal.toFixed(2)}</span>
                </div>
              </div>

              {/* Room Order Guest WhatsApp Verification */}
              {isRoom && (
                verifiedGuestPhone ? (
                  <div className="border border-emerald-200 bg-emerald-50 rounded p-3 flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-emerald-900 font-semibold">
                      <span>✓</span>
                      <span>WhatsApp Verified: {verifiedGuestPhone}</span>
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 uppercase tracking-wider">
                      Room Verified
                    </span>
                  </div>
                ) : (
                  <div className="border border-neutral-200 rounded p-3 bg-white space-y-2.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <h4 className="font-bold text-neutral-900 uppercase tracking-wider text-[11px]">
                          WHATSAPP VERIFICATION REQUIRED
                        </h4>
                        <p className="text-[11px] text-neutral-500 mt-0.5">
                          Verify your mobile number once to order for Room {tableNumber}
                        </p>
                      </div>
                    </div>

                    {!hasOtpSent ? (
                      <div className="flex gap-2">
                        <input
                          type="tel"
                          value={phoneInput}
                          onChange={(e) => {
                            setPhoneInput(e.target.value);
                            if (otpError) setOtpError(null);
                          }}
                          placeholder="WhatsApp number (e.g. +91 98200 12345)"
                          className="flex-1 min-w-0 border border-neutral-300 rounded px-3 py-2 text-xs text-neutral-900 focus:outline-none focus:border-neutral-900"
                        />
                        <button
                          type="button"
                          onClick={handleRequestOtp}
                          disabled={isBusy}
                          className="px-3 py-2 bg-neutral-900 hover:bg-neutral-800 disabled:opacity-60 text-white rounded text-[11px] font-bold uppercase tracking-wider shrink-0"
                        >
                          {isSendingOtp ? 'Sending...' : 'Send OTP'}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-neutral-600">
                          <span>
                            Code sent to <strong className="text-neutral-900">{otpSentToPhone}</strong>
                          </span>
                          <div className="flex items-center gap-3">
                            <button
                              type="button"
                              onClick={() => {
                                setOtpSentToPhone('');
                                setOtpInput('');
                                setDemoOtpHint('');
                                setOtpError(null);
                              }}
                              className="font-bold text-neutral-600 hover:text-neutral-900 underline"
                            >
                              Change
                            </button>
                            <button
                              type="button"
                              onClick={handleRequestOtp}
                              disabled={isBusy}
                              className="font-bold text-[#E11D23] hover:text-red-700 disabled:opacity-60"
                            >
                              {isSendingOtp ? 'Sending...' : 'Resend'}
                            </button>
                          </div>
                        </div>

                        {demoOtpHint && (
                          <div className="rounded border border-blue-200 bg-blue-50 px-2.5 py-1.5 text-[11px] font-semibold text-blue-800">
                            Test Mode WhatsApp OTP: <span className="font-mono font-bold">{demoOtpHint}</span>
                          </div>
                        )}

                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={otpInput}
                          onChange={(e) => {
                            setOtpInput(e.target.value.replace(/\D/g, ''));
                            if (otpError) setOtpError(null);
                          }}
                          placeholder="Enter 4–6 digit WhatsApp OTP"
                          autoFocus
                          className="w-full border border-neutral-300 rounded px-3 py-2 text-sm font-bold tracking-[0.25em] text-center text-neutral-900 focus:outline-none focus:border-neutral-900"
                        />
                      </div>
                    )}

                    {otpError && (
                      <p className="text-[11px] font-semibold text-[#E11D23]">{otpError}</p>
                    )}
                  </div>
                )
              )}
            </>
          ) : (
            !hasPlacedOrders && (
              <div className="border border-dashed border-neutral-200 rounded p-6 text-center text-xs text-neutral-500">
                Your tab is empty. Add items from the menu to place an order.
              </div>
            )
          )}

          {/* Previously Placed Kitchen Orders */}
          {hasPlacedOrders && (
            <div className="space-y-3">
              {!hasDraftItems &&
                latestActiveOrder &&
                latestActiveOrder.rawStatus !== 'CANCELLED' &&
                latestActiveOrder.rawStatus !== 'REJECTED' && (
                  <OrderLiveTracker
                    status={latestActiveOrder.status}
                    title={
                      placedOrders.length > 1
                        ? 'LATEST ORDER STATUS'
                        : 'LIVE ORDER STATUS'
                    }
                    estimatedMinutes={12}
                  />
                )}

              <div className="border border-neutral-200 rounded p-3 bg-neutral-50/70 space-y-2.5">
                <div className="flex items-center justify-between">
                  <h4 className="text-xs font-bold text-neutral-900 uppercase tracking-wider">
                    ALREADY SENT TO KITCHEN ({placedOrders.length})
                  </h4>
                  <span className="text-xs font-bold text-neutral-900">
                    Tab: ₹{sessionRunningTotal.toFixed(2)}
                  </span>
                </div>

                <div className="space-y-2">
                  {placedOrders.map((order, idx) => {
                    const orderNumber = placedOrders.length - idx;
                    const displayStatus =
                      order.rawStatus === 'PREPARING'
                        ? 'COOKING'
                        : order.rawStatus.toUpperCase();

                    return (
                      <div
                        key={order.id}
                        className="bg-white border border-neutral-200 rounded p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-neutral-900 uppercase tracking-wider text-[11px]">
                            Order #{orderNumber}
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="font-bold text-neutral-800">
                              ₹{order.total.toFixed(2)}
                            </span>
                            <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-neutral-100 border border-neutral-300 text-neutral-800 uppercase tracking-wider">
                              {displayStatus}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-0.5 text-[11px] text-neutral-600">
                          {order.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex justify-between gap-2"
                            >
                              <span className="truncate">
                                {item.quantity}x {item.name}
                                {item.specialNotes ? ` (${item.specialNotes})` : ''}
                              </span>
                              <span className="shrink-0 font-medium text-neutral-700">
                                ₹{(item.unitPrice * item.quantity).toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Action Bottom Bar */}
        <div className="p-4 border-t border-neutral-200 bg-white space-y-2">
          {hasDraftItems ? (
            <button
              onClick={handleVerifyAndSendOrder}
              disabled={isBusy}
              type="button"
              className="w-full bg-[#E11D23] hover:bg-red-700 disabled:opacity-60 text-white font-bold py-3 rounded text-xs uppercase tracking-wider transition-colors active:bg-red-800"
            >
              {isPlacingOrder
                ? 'SENDING TO KITCHEN...'
                : isSendingOtp
                  ? 'SENDING WHATSAPP OTP...'
                  : isVerifyingOtp
                    ? 'VERIFYING OTP...'
                    : requiresRoomVerification
                      ? hasOtpSent
                        ? `VERIFY & SEND TO KITCHEN (₹${draftGrandTotal.toFixed(2)}) →`
                        : 'SEND WHATSAPP OTP →'
                      : `SEND ORDER TO KITCHEN (₹${draftGrandTotal.toFixed(2)}) →`}
            </button>
          ) : hasPlacedOrders ? (
            <div className="space-y-2">
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={onPayOnline}
                  type="button"
                  className="bg-neutral-900 hover:bg-neutral-800 text-white font-bold py-2.5 rounded text-xs uppercase tracking-wider transition-colors"
                >
                  PAY VIA UPI / CARD (₹{sessionRunningTotal.toFixed(0)})
                </button>
                <button
                  onClick={onPayCash}
                  type="button"
                  className="bg-white border border-neutral-300 hover:border-neutral-900 text-neutral-900 font-bold py-2.5 rounded text-xs uppercase tracking-wider transition-colors"
                >
                  REQUEST CASH BILL
                </button>
              </div>
              <button
                onClick={onClose}
                type="button"
                className="w-full text-center text-[11px] font-bold text-neutral-600 hover:text-neutral-900 py-1 uppercase tracking-wider"
              >
                + Add More Items to Order
              </button>
            </div>
          ) : (
            <button
              onClick={onClose}
              type="button"
              className="w-full bg-neutral-900 hover:bg-neutral-800 text-white font-bold py-3 rounded text-xs uppercase tracking-wider transition-colors"
            >
              BACK TO MENU
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
