import { useCallback, useEffect, useState } from "react";
import { purchaseService, type CoinProduct, type PurchaseResult } from "../services/purchaseService";

type PurchaseState = {
  isLoading: boolean;
  errorMessage: string;
  purchasedCoins: number;
};

const initialState: PurchaseState = {
  isLoading: false,
  errorMessage: "",
  purchasedCoins: 0,
};

export function usePurchase() {
  const [products, setProducts] = useState<CoinProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState(false);
  const [state, setState] = useState<PurchaseState>(initialState);

  const loadProducts = useCallback(async () => {
    setLoadingProducts(true);
    try {
      const list = await purchaseService.getAvailableProducts();
      setProducts(list);
    } catch {
      setProducts([]);
    } finally {
      setLoadingProducts(false);
    }
  }, []);

  useEffect(() => {
    void purchaseService.initialize();
    void loadProducts();
  }, [loadProducts]);

  const purchase = useCallback(async (productId: string): Promise<PurchaseResult> => {
    setState({ isLoading: true, errorMessage: "", purchasedCoins: 0 });
    try {
      const result = await purchaseService.purchaseProduct(productId);
      if (result.isSuccess) {
        setState({ isLoading: false, errorMessage: "", purchasedCoins: result.coins ?? 0 });
      } else if (result.isCancelled) {
        setState({ isLoading: false, errorMessage: "", purchasedCoins: 0 });
      } else {
        setState({
          isLoading: false,
          errorMessage: result.errorMessage ?? "구매에 실패했습니다.",
          purchasedCoins: 0,
        });
      }
      return result;
    } catch {
      const failed: PurchaseResult = {
        isSuccess: false,
        isCancelled: false,
        errorMessage: "구매 처리 중 오류가 발생했습니다.",
      };
      setState({ isLoading: false, errorMessage: failed.errorMessage ?? "", purchasedCoins: 0 });
      return failed;
    }
  }, []);

  const reset = useCallback(() => {
    setState(initialState);
  }, []);

  return {
    products,
    loadingProducts,
    state,
    purchase,
    loadProducts,
    reset,
  };
}
