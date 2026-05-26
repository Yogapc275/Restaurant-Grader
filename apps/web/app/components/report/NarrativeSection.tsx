import ReactMarkdown from 'react-markdown';

interface Props {
  markdown: string;
}

export default function NarrativeSection({ markdown }: Props) {
  return (
    <div className="bg-white rounded-2xl shadow-sm border border-gray-200 p-6">
      <h2 className="text-xl font-bold text-gray-900 mb-4">Analysis Summary</h2>
      <div className="prose prose-gray max-w-none text-gray-700">
        <ReactMarkdown>{markdown}</ReactMarkdown>
      </div>
    </div>
  );
}
