export function CandidateMark({ name, id }: { name: string; id: number }) {
  const words = name.trim().split(/\s+/);
  const initials = [words[0], ...(words.length > 1 ? [words[words.length - 1]] : [])]
    .map(word => Array.from(word)[0]).join("").toUpperCase();
  return (
    <span aria-hidden="true" className="candidate-mark" data-tone={id % 4}>
      {initials || id}
    </span>
  );
}
