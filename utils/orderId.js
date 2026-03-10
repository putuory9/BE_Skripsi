export function generateOrderId(prefix = "order") {
    return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
}