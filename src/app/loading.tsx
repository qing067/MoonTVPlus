export default function Loading() {
  return (
    <div className='px-4 py-6 sm:px-8' aria-busy='true' aria-label='加载中'>
      <div className='h-8 w-40 rounded-lg bg-gray-200/70 dark:bg-gray-800 animate-pulse' />
      <div className='mt-6 grid grid-cols-3 gap-3 sm:grid-cols-4 md:grid-cols-5 lg:grid-cols-6 xl:grid-cols-7'>
        {Array.from({ length: 14 }).map((_, i) => (
          <div key={i} className='animate-pulse'>
            <div className='aspect-[2/3] rounded-xl bg-gray-200/70 dark:bg-gray-800' />
            <div className='mt-2 h-4 rounded bg-gray-200/70 dark:bg-gray-800' />
            <div className='mt-1 h-3 w-2/3 rounded bg-gray-200/50 dark:bg-gray-800/70' />
          </div>
        ))}
      </div>
    </div>
  );
}
