/** The 💀 of a goal without any progress; screen readers announce it as "No progress". */
export function NoProgressMark() {
  return (
    <span role="img" aria-label="No progress" className="ml-1">
      💀
    </span>
  );
}
