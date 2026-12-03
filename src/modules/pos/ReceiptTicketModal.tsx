import React, { useEffect } from 'react';
import { Printer, Scissors, X } from 'lucide-react';
import {
  BENEFIT_CATEGORY_LABELS,
  PAYMENT_METHOD_LABELS,
  SERVING_MODE_LABELS,
} from '../../data/seedData';
import type { CanteenOrder, CanteenSettings } from '../../types/canteen';
import { formatRub, formatTicketNumber } from '../../utils/canteenLogic';

interface ReceiptTicketModalProps {
  order: CanteenOrder | null;
  settings: CanteenSettings;
  onClose: () => void;
}

/**
 * Модальное окно предпросмотра и печати:
 * 1) Кассовый чек (остается у посетителя)
 * 2) Линия отрыва
 * 3) Отрывной талон на раздачу / кухню с крупным номером заказа и весом порций.
 */
export const ReceiptTicketModal: React.FC<ReceiptTicketModalProps> = ({
  order,
  settings,
  onClose,
}) => {
  useEffect(() => {
    if (!order) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [order, onClose]);

  if (!order) return null;

  const ticketNumStr = formatTicketNumber(order.ticketNumber);

  const handlePrintReceipt = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 print-receipt-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-md max-h-[92vh] flex flex-col bg-white rounded-2xl border border-[#E2E5E1] shadow-2xl overflow-hidden print-receipt-card">
        {/* Верхняя панель управления (скрывается при печати) */}
        <div className="no-print shrink-0 px-5 py-3.5 border-b border-[#E2E5E1] flex items-center justify-between gap-3 bg-[#FAFBF9]">
          <div>
            <h2 id="receipt-modal-title" className="text-base font-bold text-[#18201B]">
              Чек и талон на раздачу · №{ticketNumStr}
            </h2>
            <p className="text-xs text-[#525C55]">
              Готов к печати на чековом принтере (80 мм)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть окно чека"
            className="w-8 h-8 rounded-lg text-[#525C55] hover:bg-[#E2E5E1]/60 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Тело термочека (прокручивается на экране, печатается целиком 1-в-1) */}
        <div className="flex-1 overflow-y-auto p-5 bg-[#F6F7F5] print:overflow-visible print:bg-white print:p-0">
          <div
            data-testid="printable-receipt-sheet"
            className="bg-white border border-[#D4D9D2] print:border-0 rounded-lg p-5 font-mono text-xs text-[#18201B] leading-relaxed shadow-xs print:shadow-none"
          >
            {/* === ЧАСТЬ 1: КАССОВЫЙ ЧЕК === */}
            <div className="text-center border-b border-dashed border-[#9CA3AF] pb-3">
              <p className="font-bold text-sm tracking-tight">{settings.shortName}</p>
              <p className="text-[11px] text-[#525C55] mt-0.5 leading-snug">
                {settings.organizationName}
              </p>
              <p className="text-[11px] text-[#525C55] mt-0.5 leading-snug">
                {settings.address}
              </p>
              <p className="text-[11px] text-[#525C55]">ИНН {settings.inn}</p>
              <p className="text-[11px] font-bold mt-2 tracking-wider">КАССОВЫЙ ЧЕК</p>
            </div>

            <div className="py-2.5 border-b border-dashed border-[#9CA3AF] space-y-0.5 text-[11px]">
              <div className="flex justify-between">
                <span className="text-[#525C55]">Чек:</span>
                <span className="font-semibold tabular-nums">{order.receiptNumber}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#525C55]">Дата / время:</span>
                <span className="tabular-nums">{order.createdAt}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#525C55]">Кассир:</span>
                <span>{order.cashierName}</span>
              </div>
              {order.status === 'voided' && (
                <div className="text-center text-[#dc2626] pt-1">
                  <p className="font-bold">*** ВОЗВРАТ / ЧЕК АННУЛИРОВАН ***</p>
                  {order.voidReason && (
                    <p className="text-[10px] font-normal mt-0.5">
                      Причина: {order.voidReason}
                    </p>
                  )}
                </div>
              )}
            </div>

            {/* Позиции чека */}
            <div className="py-3 border-b border-dashed border-[#9CA3AF] space-y-2">
              {order.items.map((item) => (
                <div key={item.dishId}>
                  <div className="flex justify-between gap-2">
                    <span className="font-medium leading-snug">
                      [{item.dishCode}] {item.dishName}
                    </span>
                  </div>
                  <div className="flex justify-between text-[11px] text-[#525C55] tabular-nums pl-2">
                    <span>
                      {item.quantity} шт × {item.unitPrice} ₽ ({item.weightGrams} г)
                    </span>
                    <span className="font-semibold text-[#18201B]">
                      {formatRub(item.lineTotal)}
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Итоги оплаты */}
            <div className="py-3 space-y-1">
              {order.discountAmount && order.discountAmount > 0 ? (
                <>
                  <div className="flex justify-between text-[11px] text-[#525C55] tabular-nums">
                    <span>Подытог:</span>
                    <span>{formatRub(order.subtotalAmount ?? order.totalAmount + order.discountAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-semibold text-[#15803d] tabular-nums">
                    <span>Скидка (комплексный обед):</span>
                    <span>−{formatRub(order.discountAmount)}</span>
                  </div>
                </>
              ) : null}
              <div className="flex justify-between text-sm font-bold tabular-nums">
                <span>ИТОГО:</span>
                <span>{formatRub(order.totalAmount)}</span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[#525C55]">Способ оплаты:</span>
                <span className="font-semibold">
                  {PAYMENT_METHOD_LABELS[order.paymentMethod]}
                  {order.paymentMethod === 'subsidy' && order.customerPayAmount > 0
                    ? ` + доплата (${order.coPayMethod === 'card' ? 'карта' : 'нал'})`
                    : ''}
                </span>
              </div>
              <div className="flex justify-between text-[11px]">
                <span className="text-[#525C55]">Подача заказа:</span>
                <span className="font-semibold">
                  {SERVING_MODE_LABELS[order.servingMode ?? 'dine_in']}
                </span>
              </div>
              {order.paymentMethod === 'cash' && (
                <>
                  <div className="flex justify-between text-[11px] tabular-nums">
                    <span className="text-[#525C55]">Внесено наличными:</span>
                    <span>{formatRub(order.cashReceived ?? order.customerPayAmount)}</span>
                  </div>
                  <div className="flex justify-between text-[11px] font-bold tabular-nums">
                    <span>Сдача:</span>
                    <span>{formatRub(order.cashChange ?? 0)}</span>
                  </div>
                </>
              )}
              {order.paymentMethod === 'subsidy' && (
                <>
                  {order.benefitRecipientName && (
                    <div className="flex justify-between text-[11px] gap-2">
                      <span className="text-[#525C55] shrink-0">Льготник (ФИО):</span>
                      <span className="font-semibold text-right">{order.benefitRecipientName}</span>
                    </div>
                  )}
                  {order.benefitCategory && (
                    <div className="flex justify-between text-[11px] gap-2">
                      <span className="text-[#525C55] shrink-0">Категория льготы:</span>
                      <span className="text-right">
                        {BENEFIT_CATEGORY_LABELS[order.benefitCategory]}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[11px] font-semibold text-[#15803d] tabular-nums">
                    <span>Покрыто льготой (бюджет):</span>
                    <span>{formatRub(order.subsidyCoveredAmount ?? order.totalAmount)}</span>
                  </div>
                  {order.customerPayAmount > 0 ? (
                    <>
                      <div className="flex justify-between text-[11px] font-semibold text-[#b45309] tabular-nums">
                        <span>
                          Доплата ({order.coPayMethod === 'card' ? 'Карта' : 'Наличные'}):
                        </span>
                        <span>{formatRub(order.customerPayAmount)}</span>
                      </div>
                      {order.coPayMethod === 'cash' && (
                        <>
                          <div className="flex justify-between text-[11px] tabular-nums">
                            <span className="text-[#525C55]">Внесено наличными:</span>
                            <span>{formatRub(order.cashReceived ?? order.customerPayAmount)}</span>
                          </div>
                          <div className="flex justify-between text-[11px] font-bold tabular-nums">
                            <span>Сдача:</span>
                            <span>{formatRub(order.cashChange ?? 0)}</span>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <div className="flex justify-between text-[11px] font-semibold text-[#15803d]">
                      <span>К оплате посетителем:</span>
                      <span>0 ₽ (бюджет)</span>
                    </div>
                  )}
                </>
              )}
              <p className="text-center text-[10px] text-[#6B726D] pt-2">
                Спасибо за покупку! Приятного аппетита!
              </p>
            </div>

            {/* === ЛИНИЯ ОТРЫВА === */}
            <div className="my-3 flex items-center gap-2 text-[10px] text-[#6B726D]">
              <Scissors className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <div className="flex-1 border-t-2 border-dashed border-[#9CA3AF]" />
              <span className="whitespace-nowrap font-semibold">ОТРЫВНОЙ ТАЛОН</span>
              <div className="flex-1 border-t-2 border-dashed border-[#9CA3AF]" />
            </div>

            {/* === ЧАСТЬ 2: ОТРЫВНОЙ ТАЛОН НА РАЗДАЧУ / КУХНЮ === */}
            <div className="pt-2">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#E2E5E1]">
                <div>
                  <p className="text-[10px] text-[#525C55]">ТАЛОН НА ЛИНИЮ РАЗДАЧИ</p>
                  <p
                    data-testid="receipt-ticket-number"
                    className="text-xl font-extrabold tracking-tight text-[#18201B] tabular-nums"
                  >
                    ТАЛОН № {ticketNumStr}
                  </p>
                </div>
                <div className="text-right text-[11px] tabular-nums">
                  <p
                    data-testid="receipt-serving-mode"
                    className={`font-extrabold uppercase ${
                      order.servingMode === 'takeaway' ? 'text-[#b45309]' : 'text-[#15803d]'
                    }`}
                  >
                    {order.servingMode === 'takeaway' ? 'С СОБОЙ' : 'СРАЗУ (В ЗАЛЕ)'}
                  </p>
                  <p className="text-[#525C55]">
                    {order.paymentMethod === 'subsidy' ? 'ЛЬГОТА' : 'ОПЛАЧЕНО'} · {order.time}
                  </p>
                </div>
              </div>

              {order.benefitRecipientName && (
                <div className="mt-2 px-2 py-1.5 rounded bg-[#FFFBEB] border border-[#FDE68A] text-[11px]">
                  <span className="font-semibold">Льготник:</span> {order.benefitRecipientName}
                </div>
              )}

              <ul className="py-2.5 space-y-1.5">
                {order.items.map((item) => (
                  <li key={`t-${item.dishId}`} className="flex items-start justify-between gap-2">
                    <span className="font-semibold leading-snug">
                      {item.dishName}{' '}
                      <span className="font-normal text-[#525C55]">({item.weightGrams} г)</span>
                    </span>
                    <span className="font-bold text-sm tabular-nums whitespace-nowrap shrink-0">
                      × {item.quantity}
                    </span>
                  </li>
                ))}
              </ul>

              {order.comment && (
                <div className="mt-1 p-2 rounded bg-[#FAFBF9] border border-[#E2E5E1] text-[11px]">
                  <span className="font-semibold">Примечание:</span> {order.comment}
                </div>
              )}

              <p className="text-center text-[10px] text-[#525C55] mt-2.5 pt-2 border-t border-dashed border-[#D4D9D2]">
                Предъявите талон повару на линии раздачи · {settings.shortName}
              </p>
            </div>
          </div>
        </div>

        {/* Кнопки печати и закрытия (скрываются при печати) */}
        <div className="no-print shrink-0 px-5 py-3.5 border-t border-[#E2E5E1] bg-white flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-lg border border-[#D4D9D2] text-sm font-medium text-[#18201B] hover:bg-[#F6F7F5] cursor-pointer"
          >
            Новый заказ
          </button>
          <button
            type="button"
            onClick={handlePrintReceipt}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#15803d] hover:bg-[#166534] text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4" aria-hidden="true" />
            <span>Печатать чек и талон</span>
          </button>
        </div>
      </div>
    </div>
  );
};
