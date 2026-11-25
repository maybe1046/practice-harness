import { placeOrder } from "../../order-book/index.ts";

export function take(): bigint {
  return placeOrder(1n);
}
