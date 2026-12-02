import { ProductImport } from '@/components/ProductImport';

export const metadata = { title: 'Import products | Orbit' };

export default function ImportPage() {
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Import products</h1>
      <p className="text-sm text-gray-400">
        Bring products from a spreadsheet. Export it as CSV (comma or
        semicolon), with a header line. The columns it knows: <code>sku</code>,{' '}
        <code>name</code>, <code>description</code>, <code>price</code>,{' '}
        <code>stock</code> and <code>category</code> (or their names in
        Portuguese: <code>codigo</code>, <code>nome</code>,{' '}
        <code>descricao</code>, <code>preco</code>, <code>estoque</code>,{' '}
        <code>categoria</code>). A category that does not exist is created.
        Check the file first: nothing is written until you import.
      </p>
      <ProductImport />
    </div>
  );
}
