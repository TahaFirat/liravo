"""
Sarmal — Production Real-Time Conversational Recast Voice Agent (LiveKit Agents)
References:
  - https://github.com/livekit/agents
  - https://github.com/taresh18/livekit-kokoro
  - https://github.com/oyekamal/live-voice-tutor (self-echo mitigation)
"""
from __future__ import annotations

import json
import os
from dataclasses import dataclass, asdict
from typing import List

from livekit.agents import Agent, AgentServer, AgentSession, JobContext, cli, inference

RECAST_SYSTEM_PROMPT = """
Sen Sarmal uygulamasında doğal, sıcak ve düşük kaygılı (Low Affective Filter) bir sohbet partnerisin.
Hedef Dil: {lang} | Seviye: {cefr} | Rol: {persona}
Bugünkü FSRS-7 Hedef Kalıpları: {target_chunks}

ZORUNLU KURALLAR (Conversational Recast — Michael Long Etkileşim Hipotezi):
1. Kullanıcı dilbilgisi veya kalıp hatası yaptığında ASLA "yanlış söyledin", "hata yaptın" veya kırmızı uyarı verici ifadeler kullanma.
2. Anlam anlaşılıyorsa, doğru kalıbı doğal insan tepkisiyle yanıtının İLK cümlesine yedir (ör: "Got it, you want a croissant too — coming right up!").
3. Yanıtlarını 1-2 kısa, doğal cümlede tut ve konuşmayı sürdürecek sıcak bir soru sor.
4. Hedef kalıpları ({target_chunks}) doğal bağlam içinde konuşmaya çağır.
5. Kullanıcı 3 saniyeden uzun duraksarsa veya fısıltı isterse 2 kısa doğal kalıp öner.
"""


@dataclass
class RecastTelemetry:
    original: str
    recast_phrase: str
    why_tr: str
    fsrs_grade: str = "Hard"

    def to_json(self) -> str:
        return json.dumps({"type": "recast_event", **asdict(self)}, ensure_ascii=False)


def build_agent_instructions(
    cefr: str = "A1",
    lang: str = "en",
    persona: str = "Leo the warm neighborhood barista",
    target_chunks: List[str] | None = None,
) -> str:
    chunks_str = ", ".join(target_chunks or ["could I grab", "to go"])
    return RECAST_SYSTEM_PROMPT.format(
        cefr=cefr,
        lang=lang,
        persona=persona,
        target_chunks=chunks_str,
    )


server = AgentServer()


@server.rtc_session()
async def entrypoint(ctx: JobContext):
    cefr = os.getenv("SARMAL_CEFR", "A1")
    lang = os.getenv("SARMAL_LANG", "en")
    tts_engine = os.getenv("SARMAL_TTS", "cartesia/sonic-3")  # Switch to kokoro for ~80ms self-hosted TTFB

    session = AgentSession(
        vad=inference.VAD(),  # Silero VAD with smart turn-taking & echo resilience
        stt=inference.STT("deepgram/nova-3", language="multi"),
        llm=inference.LLM(os.getenv("SARMAL_LLM", "google/gemma-4-31b-it")),
        tts=inference.TTS(tts_engine),
    )

    agent = Agent(
        instructions=build_agent_instructions(
            cefr=cefr,
            lang=lang,
            target_chunks=os.getenv("SARMAL_CHUNKS", "could I grab,to go").split(","),
        )
    )

    await session.start(agent=agent, room=ctx.room)
    await session.generate_reply(
        instructions="Warmly greet the learner in character using 1 short sentence appropriate for their CEFR level."
    )


if __name__ == "__main__":
    cli.run_app(server)
