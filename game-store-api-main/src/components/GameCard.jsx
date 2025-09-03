// src/components/GameCard.jsx
export default function GameCard({ title, genre, price, rating, discount, image }) {
  return (
    <div className="rounded-2xl overflow-hidden bg-[#1b1033] text-white shadow-xl">
      {/* IMAGE */}
      <div className="relative aspect-[16/9] bg-black">
        <img
          src={image}
          alt={`${title} cover`}
          className="absolute inset-0 h-full w-full object-cover"
          loading="lazy"
        />
        {discount ? (
          <span className="absolute top-3 left-3 rounded-lg bg-amber-400/90 px-2 py-1 text-xs font-bold text-black">
            -{discount}%
          </span>
        ) : null}
        {rating ? (
          <span className="absolute top-3 right-3 rounded-lg bg-white/15 px-2 py-1 text-xs font-semibold">
            ★ {rating}
          </span>
        ) : null}
      </div>

      {/* CONTENT */}
      <div className="p-4">
        <h3 className="text-lg font-bold">{title}</h3>
        <p className="text-sm text-white/60">{genre}</p>

        <div className="mt-4 flex items-center justify-between">
          <span className="text-base font-semibold">${price}</span>
          <div className="flex items-center gap-2">
            <button className="rounded-full border border-white/30 px-4 py-2 text-sm">Details</button>
            <button className="rounded-full bg-gradient-to-r from-cyan-400 to-emerald-500 px-4 py-2 text-sm font-semibold text-black">
              Play
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
