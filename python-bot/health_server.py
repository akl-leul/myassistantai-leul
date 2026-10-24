import os
import json
import asyncio
import logging

logger = logging.getLogger("HealthServer")

async def run_health_server(port: int = 8080):
    async def handle_request(reader: asyncio.StreamReader, writer: asyncio.StreamWriter):
        try:
            line = await reader.readline()
            while True:
                header = await reader.readline()
                if not header or header in (b"\r\n", b"\n"):
                    break

            body = json.dumps({
                "status": "ok",
                "service": "telegram-userbot",
                "message": "Personal AI Representative is running 24/7"
            }).encode("utf-8")

            res = (
                b"HTTP/1.1 200 OK\r\n"
                b"Content-Type: application/json\r\n"
                b"Content-Length: " + str(len(body)).encode("ascii") + b"\r\n"
                b"Connection: close\r\n\r\n" + body
            )
            writer.write(res)
            await writer.drain()
        except Exception as e:
            logger.debug(f"Health check error: {e}")
        finally:
            writer.close()
            try:
                await writer.wait_closed()
            except Exception:
                pass

    try:
        server = await asyncio.start_server(handle_request, "0.0.0.0", port)
        logger.info(f"🌐 Health server listening on http://0.0.0.0:{port}")
        return server
    except Exception as e:
        logger.warning(f"Could not bind health server on port {port}: {e}")
        return None
