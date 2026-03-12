import { useMemo, useState } from "react";
import { usePurchase } from "../../lib/providers/usePurchase";

function formatCoins(value: number): string {
  return new Intl.NumberFormat("ko-KR").format(value);
}

export function CoinPurchaseDialog({
  onClose,
  onPurchased,
}: {
  onClose: () => void;
  onPurchased: (coins: number) => void;
}) {
  const { products, loadingProducts, state, purchase } = usePurchase();
  const [selectedId, setSelectedId] = useState("");

  const selectedProduct = useMemo(
    () => products.find((item) => item.id === selectedId) ?? null,
    [products, selectedId]
  );

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card dialog-card purchase-modal" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>코인 충전</h3>
        </div>
        <div className="modal-content dialog-body">
          {loadingProducts && <p>상품 정보를 불러오는 중...</p>}
          {!loadingProducts && products.length === 0 && <p>구매 가능한 상품이 없습니다.</p>}

          {!loadingProducts &&
            products.map((product) => (
              <button
                key={product.id}
                className={selectedId === product.id ? "primary-button" : "secondary-button"}
                onClick={() => setSelectedId(product.id)}
              >
                {formatCoins(product.coins)} 코인 · {product.price}
              </button>
            ))}

          {state.errorMessage && <p className="message-box">{state.errorMessage}</p>}
        </div>
        <div className="dialog-actions">
          <button className="secondary-button" onClick={onClose}>
            취소
          </button>
          <button
            className="primary-button"
            disabled={!selectedProduct || state.isLoading}
            onClick={async () => {
              if (!selectedProduct) return;
              const result = await purchase(selectedProduct.id);
              if (result.isSuccess) {
                onPurchased(result.coins ?? 0);
                onClose();
              }
            }}
          >
            {state.isLoading ? "구매 중..." : "구매하기"}
          </button>
        </div>
      </div>
    </div>
  );
}
