FROM python:3.13-slim
RUN useradd --system --no-create-home muninn && mkdir -p /app/data
WORKDIR /app
COPY server.py .
COPY web web
ENV MUNINN_HOST=0.0.0.0 MUNINN_BASE= PYTHONDONTWRITEBYTECODE=1
EXPOSE 7079
# A fresh volume belongs to root, so hand it over first and then stop being root.
CMD ["sh", "-c", "chown muninn: data && exec setpriv --reuid=muninn --regid=muninn --init-groups --no-new-privs python3 server.py serve"]
