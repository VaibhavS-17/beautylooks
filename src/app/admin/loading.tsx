export default function AdminLoading() {
  return (
    <div className="w-full space-y-6 animate-pulse">
      <div className="space-y-2">
        <div className="h-7 w-44 bg-[#E8E2DA]/70 rounded-lg" />
        <div className="h-4 w-72 bg-[#E8E2DA]/50 rounded-md" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div
            key={i}
            className="h-28 bg-white border border-[#E8E2DA] rounded-xl p-5 flex flex-col justify-between"
          >
            <div className="h-3.5 w-24 bg-[#F5F3EF] rounded" />
            <div className="h-7 w-20 bg-[#E8E2DA]/60 rounded" />
            <div className="h-3 w-32 bg-[#F5F3EF] rounded" />
          </div>
        ))}
      </div>

      <div className="h-80 w-full bg-white border border-[#E8E2DA] rounded-xl" />
    </div>
  );
}
