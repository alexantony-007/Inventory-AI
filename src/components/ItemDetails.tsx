import PhotoGrid from "./PhotoGrid";

export default function ItemDetails({ item }: { item: any }) {
  const days = item.warranty_end
    ? Math.ceil((new Date(item.warranty_end).getTime() - Date.now()) / 86400000)
    : null;

  return (
    <div className="space-y-3">
      <div className="space-y-1 text-sm">
        {item.brand && <div>Brand: {item.brand}</div>}
        {item.model && <div>Model: {item.model}</div>}
        {item.serial_number && <div>Serial: {item.serial_number}</div>}
        {item.categories?.name && <div>Category: {item.categories.name}</div>}
        {item.asset_tag && <div>Asset tag: {item.asset_tag}</div>}
        {item.supplier_name && <div>Supplier: {item.supplier_name}</div>}
        {item.shop && <div>Shop: {item.shop}</div>}
        {item.purchase_date && <div>Purchased: {item.purchase_date}</div>}
        {item.purchase_price != null && (
          <div>
            Price: {item.purchase_price} {item.currency}
          </div>
        )}
        {days !== null && (
          <div className={days < 0 ? "text-red-700 dark:text-red-400" : days < 60 ? "font-medium text-orange-700 dark:text-orange-400" : ""}>
            Warranty:{" "}
            {days < 0 ? `ended ${-days} days ago` : `${days} days left`} (ends {item.warranty_end})
          </div>
        )}
      </div>

      {Object.keys(item.specs ?? {}).length > 0 && (
        <div className="space-y-1 rounded-lg border border-line p-3 text-sm">
          <div className="font-medium">Specifications</div>
          {Object.entries(item.specs).map(([k, v]) => (
            <div key={k}>
              {k}: {String(v)}
            </div>
          ))}
        </div>
      )}

      {item.notes && <p className="text-sm">{item.notes}</p>}

      {item.photo_paths?.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-medium">Photos</div>
          <PhotoGrid paths={item.photo_paths} />
        </div>
      )}

      {item.bills?.length > 0 && (
        <div>
          <div className="mb-1 text-sm font-medium">Bills</div>
          <PhotoGrid paths={item.bills.map((b: any) => b.photo_path)} />
          {item.bills.map(
            (b: any) =>
              b.warranty_terms && (
                <p key={b.id} className="mt-1 text-xs text-ink/60">
                  Warranty on bill: {b.warranty_terms}
                </p>
              )
          )}
        </div>
      )}
    </div>
  );
}
