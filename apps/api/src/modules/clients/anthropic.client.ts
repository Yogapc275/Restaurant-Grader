import { Injectable, Logger } from '@nestjs/common';
import Groq from 'groq-sdk';
import { AppConfigService } from '../../config/app-config.service';

export interface NarrativeInput {
  restaurantName: string;
  city: string;
  overallScore: number;
  grade: string;
  gbpScore?: number;
  criticalFindings: string[];
  warningFindings: string[];
}

export interface NarrativeOutput {
  headline: string;
  narrative: string;
}

const NARRATIVE_FALLBACK = (input: NarrativeInput): NarrativeOutput => ({
  headline: `${input.restaurantName} scores ${input.overallScore}/100 online`,
  narrative: `${input.restaurantName} in ${input.city} received an overall grade of ${input.grade} (${input.overallScore}/100) based on its online presence analysis.\n\n${
    input.criticalFindings.length > 0
      ? `Critical issues to address: ${input.criticalFindings.slice(0, 3).join(', ')}. Fixing these will significantly improve your online visibility and customer acquisition.`
      : 'Your online presence shows some areas for improvement. Review the findings below for specific recommendations.'
  }`,
});

@Injectable()
export class AnthropicClient {
  private readonly logger = new Logger(AnthropicClient.name);
  private readonly client: Groq | null;

  constructor(private readonly config: AppConfigService) {
    const key = config.groqApiKey ?? config.anthropicApiKey;
    this.client = key ? new Groq({ apiKey: key }) : null;
    if (!this.client) {
      this.logger.warn('No GROQ_API_KEY set — narrative generation will use fallback template');
    }
  }

  async generateNarrative(input: NarrativeInput): Promise<NarrativeOutput> {
    if (!this.client) return NARRATIVE_FALLBACK(input);

    try {
      const completion = await this.client.chat.completions.create({
        model: 'llama-3.3-70b-versatile',
        max_tokens: 1024,
        messages: [
          {
            role: 'system',
            content:
              'You are a restaurant marketing analyst. Write concise, honest, actionable reports for restaurant owners. Never make up statistics not provided. Respond with only valid JSON: {"headline": "...", "narrative": "paragraph1\\n\\nparagraph2"}',
          },
          {
            role: 'user',
            content: `Restaurant: ${input.restaurantName} in ${input.city}
Overall Score: ${input.overallScore}/100 (Grade: ${input.grade})
GBP Score: ${input.gbpScore ?? 'N/A'}/100

Critical Issues:
${input.criticalFindings.length > 0 ? input.criticalFindings.map((f) => `- ${f}`).join('\n') : '- None'}

Warning Issues:
${input.warningFindings.length > 0 ? input.warningFindings.map((f) => `- ${f}`).join('\n') : '- None'}

Write a 2-paragraph executive summary for the restaurant owner.
Paragraph 1: Overall assessment and what's working.
Paragraph 2: The 2-3 most important things to fix and why.
Include a compelling headline under 15 words.
Respond with only valid JSON.`,
          },
        ],
      });

      const text = completion.choices[0]?.message?.content ?? '';
      const jsonMatch = text.match(/\{[\s\S]*\}/);
      if (!jsonMatch) throw new Error('No JSON in response');

      const parsed = JSON.parse(jsonMatch[0]) as { headline?: string; narrative?: string };
      if (!parsed.headline || !parsed.narrative) throw new Error('Missing fields in response');

      return { headline: parsed.headline, narrative: parsed.narrative };
    } catch (err) {
      this.logger.error('Groq narrative generation failed, using fallback', err);
      return NARRATIVE_FALLBACK(input);
    }
  }
}
