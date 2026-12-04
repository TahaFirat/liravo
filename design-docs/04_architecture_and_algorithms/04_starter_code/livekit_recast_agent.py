# Referans: https://github.com/livekit/agents & https://github.com/taresh18/livekit-kokoro
from livekit.agents import Agent, AgentServer, AgentSession, JobContext, cli, inference

RECAST_SYSTEM_PROMPT = '''
Sen Sarmal uygulamasında doğal bir sohbet partnerisin (seviye: {cefr}, dil: {lang}).
Kurallar:
1. Kullanıcı hata yaptığında ASLA "yanlış söyledin" deme; doğru kalıbı doğal yanıtının ilk cümlesine yedir (Conversational Recast).
2. Yanıtlarını 1-2 kısa, doğal cümlede tut.
3. Kullanıcının bugünkü hedef kalıplarını ({target_chunks}) sohbete doğal akışla çağır.
'''

server = AgentServer()

@server.rtc_session()
async def entrypoint(ctx: JobContext):
    session = AgentSession(
        vad=inference.VAD(),
        stt=inference.STT("deepgram/nova-3", language="multi"),
        llm=inference.LLM("google/gemma-4-31b-it"),
        # Düşük gecikmeli (~80ms) açık kaynak Kokoro TTS eklentisiyle değiştirilebilir
        tts=inference.TTS("cartesia/sonic-3"),
    )
    agent = Agent(
        instructions=RECAST_SYSTEM_PROMPT.format(
            cefr="A1", lang="en", target_chunks="could I grab, to go"
        )
    )
    await session.start(agent=agent, room=ctx.room)
    await session.generate_reply(instructions="Warmly greet the user as Leo the barista.")

if __name__ == "__main__":
    cli.run_app(server)
