export type CoinProduct = {
  id: string;
  coins: number;
  price: string;
  title: string;
};

export type PurchaseResult = {
  isSuccess: boolean;
  isCancelled: boolean;
  coins?: number;
  errorMessage?: string;
};

const DEFAULT_PRODUCTS: CoinProduct[] = [
  { id: "coin_1000", coins: 1000, price: "₩3,000", title: "코인 1000개" },
  { id: "coin_3000", coins: 3000, price: "₩7,000", title: "코인 3000개" },
  { id: "coin_5000", coins: 5000, price: "₩10,000", title: "코인 5000개" },
];

class PurchaseService {
  async initialize(): Promise<void> {
    // Web build keeps purchase service as a stub until store SDK is attached.
  }

  async setUserId(_userId: string): Promise<void> {
    // no-op
  }

  async getAvailableProducts(): Promise<CoinProduct[]> {
    return DEFAULT_PRODUCTS;
  }

  async purchaseProduct(_productId: string): Promise<PurchaseResult> {
    return {
      isSuccess: false,
      isCancelled: false,
      errorMessage: "웹 결제 모듈이 아직 연결되지 않았습니다.",
    };
  }

  async restorePurchases(): Promise<boolean> {
    return false;
  }
}

export const purchaseService = new PurchaseService();
