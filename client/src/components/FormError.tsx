// the error box above a form: a message and, optionally, a list of details
export function FormError({ message, items }: { message: string; items?: string[] }) {
  return (
    <div role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
      <p className="font-medium">{message}</p>
      {items && items.length > 0 && (
        <ul className="mt-1 list-disc pl-5">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  )
}
