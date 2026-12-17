export default function WeekNavigator({
  weeks = [],
  currentWeek,
  onSelectWeek,
  loading,
}) {
  const currentIndex = weeks.findIndex((w) => w._id === currentWeek?._id);

  const hasPrev = currentIndex > 0;
  const hasNext = currentIndex !== -1 && currentIndex < weeks.length - 1;

  const handlePrev = () => {
    if (hasPrev) onSelectWeek(weeks[currentIndex - 1]);
  };
  const handleNext = () => {
    if (hasNext) onSelectWeek(weeks[currentIndex + 1]);
  };

  const formatDate = (dateStr) => {
    if (!dateStr) return "";
    return new Date(dateStr).toLocaleDateString("ar-SA", {
      month: "numeric",
      day: "numeric",
      // year: "numeric",
    });
  };

  if (loading) {
    return <p className="w-54 h-10 bg-slate-300 animate-pulse rounded-2xl"></p>;
  }
  return (
    <>
      {/* Prev / Select / Next */}
      <div className="flex items-center gap-2 flex-1 min-w-0">
        <button
          onClick={handlePrev}
          disabled={!hasPrev}
          className="p-2.5 rounded-xl border border-gray-500 text-gray-700 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all shrink-0"
          title="الأسبوع السابق"
        >
          <svg
            className="w-4 h-4 rotate-180"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5l7 7-7 7"
            />
          </svg>
        </button>

        <div className="relative flex-1 min-w-45 max-w-xs">
          <select
            value={currentWeek?._id || ""}
            onChange={(e) => {
              const selected = weeks.find((w) => w._id === e.target.value);
              if (selected) onSelectWeek(selected);
            }}
            className="w-full appearance-none bg-gray-50 border border-gray-400 text-gray-900 text-sm font-semibold rounded-xl px-4 py-2.5 pe-9 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent cursor-pointer"
          >
            {weeks.length === 0 && <option value="">— لا توجد أسابيع —</option>}
            {weeks.map((w) => (
              <option key={w._id} value={w._id}>
                {w.label}
                {"  "}
                {/* Date range badge */}(
                {currentWeek && (
                  <>
                    {formatDate(currentWeek.startDate)}—
                    {formatDate(currentWeek.endDate)}
                  </>
                )}
                )
              </option>
            ))}
          </select>
          <div className="pointer-events-none absolute inset-y-0 left-0 flex items-center px-3 text-gray-400">
            <svg
              className="w-4 h-4"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M19 9l-7 7-7-7"
              />
            </svg>
          </div>
        </div>

        <button
          onClick={handleNext}
          disabled={!hasNext}
          className="p-2.5 rounded-xl border border-gray-500 text-gray-700 hover:bg-gray-50 disabled:opacity-30 disabled:cursor-not-allowed transition-all shrink-0"
          title="الأسبوع التالي"
        >
          <svg
            className="w-4 h-4"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M9 5l7 7-7 7"
            />
          </svg>
        </button>
      </div>
    </>
  );
}
