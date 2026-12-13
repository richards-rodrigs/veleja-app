import io
import os
import unittest
from unittest.mock import AsyncMock, patch

from authlib.integrations.starlette_client import OAuthError
from fastapi.testclient import TestClient

import auth
import database
import main


class VelejaApiIntegrationTests(unittest.TestCase):
    def setUp(self) -> None:
        self.client = TestClient(main.app)
        self.created_user_emails: list[str] = []
        self.created_vessel_ids: list[int] = []

    def tearDown(self) -> None:
        with database.db_connection() as conn:
            with conn.cursor() as cur:
                if self.created_vessel_ids:
                    cur.execute(
                        "DELETE FROM logs_auditoria WHERE entidade = 'embarcacao' AND entidade_id = ANY(%s)",
                        (self.created_vessel_ids,),
                    )
                    cur.execute(
                        "DELETE FROM embarcacoes WHERE id = ANY(%s)",
                        (self.created_vessel_ids,),
                    )
                if self.created_user_emails:
                    cur.execute(
                        "DELETE FROM usuarios WHERE email = ANY(%s)",
                        (self.created_user_emails,),
                    )

    def _login_as(self, email: str, senha: str = "veleja123") -> TestClient:
        client = TestClient(main.app)
        resp = client.post("/api/v1/auth/login", json={"email": email, "senha": senha})
        self.assertEqual(resp.status_code, 200, resp.text)
        return client

    def test_health_and_public_endpoints(self) -> None:
        health = self.client.get("/api/v1/health")
        self.assertEqual(health.status_code, 200)
        self.assertEqual(health.json(), {"status": "ok"})

        rotas = self.client.get("/api/v1/rotas")
        self.assertEqual(rotas.status_code, 200)
        rotas_data = rotas.json()
        self.assertIsInstance(rotas_data, list)
        self.assertGreater(len(rotas_data), 0)

        viagens = self.client.get("/api/v1/viagens")
        self.assertEqual(viagens.status_code, 200)
        viagens_data = viagens.json()
        if len(viagens_data) == 0:
            # Garante fixture deterministica caso viagens do seed estejam no passado
            barcarena_route = next(
                (r for r in rotas_data if "barcarena" in r["municipio_destino"].lower()),
                rotas_data[0],
            )
            with database.db_connection() as conn:
                with conn.cursor() as cur:
                    cur.execute(
                        "SELECT id FROM usuarios WHERE perfil = 'embarcacao' ORDER BY id ASC LIMIT 1"
                    )
                    op = cur.fetchone()
                    self.assertIsNotNone(op)
                    cur.execute(
                        """
                        INSERT INTO embarcacoes (
                            usuario_id, nome, tipo, capacidade, nome_piloto,
                            foto_url, descricao, status_aprovacao
                        )
                        VALUES (%s, 'Barco Fixture QA', 'Lancha rápida', 50, 'Comandante QA',
                                '/uploads/embarcacoes/estrela-do-mar.svg', 'Fixture QA', 'aprovada')
                        RETURNING id
                        """,
                        (op["id"],),
                    )
                    vessel_id = cur.fetchone()["id"]
                    self.created_vessel_ids.append(vessel_id)
                    cur.execute(
                        """
                        INSERT INTO viagens (
                            embarcacao_id, rota_id, data_partida, hora_partida,
                            hora_chegada_estimada, preco_informativo,
                            vagas_totais, vagas_disponiveis, status
                        )
                        VALUES (%s, %s, CURRENT_DATE + INTERVAL '1 day', '08:30:00', '09:15:00', 25.00, 50, 25, 'disponivel')
                        """,
                        (vessel_id, barcarena_route["id"]),
                    )
            viagens = self.client.get("/api/v1/viagens")
            self.assertEqual(viagens.status_code, 200)
            viagens_data = viagens.json()
        self.assertGreater(len(viagens_data), 0)

        barcarena = self.client.get("/api/v1/viagens", params={"destino": "Barcarena"})
        self.assertEqual(barcarena.status_code, 200)
        for trip in barcarena.json():
            self.assertTrue(
                "barcarena" in trip["destino_municipio"].lower()
                or "barcarena" in trip["destino_porto"].lower()
            )

        vessel = self.client.get("/api/v1/embarcacoes/1")
        self.assertEqual(vessel.status_code, 200)
        vessel_data = vessel.json()
        self.assertEqual(vessel_data["id"], 1)
        self.assertIn("comodidades", vessel_data)
        self.assertIn("avaliacoes", vessel_data)
        self.assertIn("viagens", vessel_data)

        missing = self.client.get("/api/v1/embarcacoes/999999")
        self.assertEqual(missing.status_code, 404)

    def test_auth_login_me_logout_and_cadastro_validation(self) -> None:
        me_anon = self.client.get("/api/v1/auth/me")
        self.assertEqual(me_anon.status_code, 401)

        bad_email = self.client.post(
            "/api/v1/auth/cadastro",
            json={
                "nome": "Teste",
                "email": "@invalido.com",
                "senha": "password123",
                "perfil": "passageiro",
            },
        )
        self.assertEqual(bad_email.status_code, 400)

        test_email = "teste.qa.veleja@example.com"
        self.created_user_emails.append(test_email)

        created = self.client.post(
            "/api/v1/auth/cadastro",
            json={
                "nome": "Passageiro QA",
                "email": test_email,
                "senha": "password123",
                "perfil": "passageiro",
            },
        )
        self.assertEqual(created.status_code, 201, created.text)
        self.assertIn(auth.SESSION_COOKIE_NAME, created.cookies)

        me = self.client.get("/api/v1/auth/me")
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["usuario"]["email"], test_email)

        logout = self.client.post("/api/v1/auth/logout")
        self.assertEqual(logout.status_code, 200)
        me_after = self.client.get("/api/v1/auth/me")
        self.assertEqual(me_after.status_code, 401)

    def test_google_oauth_redirect_and_error_handling(self) -> None:
        with (
            patch.object(main, "GOOGLE_CLIENT_ID", ""),
            patch.object(main, "GOOGLE_CLIENT_SECRET", ""),
        ):
            res = self.client.get("/api/v1/auth/google", follow_redirects=False)
            self.assertEqual(res.status_code, 302)
            self.assertIn("/login?erro=google_nao_configurado", res.headers["location"])

        fake_google = unittest.mock.MagicMock()
        fake_google.authorize_redirect = AsyncMock(
            return_value=main.RedirectResponse(
                url="https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=https%3A%2F%2Fveleja.com.br%2Fapi%2Fv1%2Fauth%2Fgoogle%2Fcallback",
                status_code=302,
            )
        )
        fake_google.authorize_access_token = AsyncMock(
            side_effect=OAuthError(error="access_denied")
        )

        with (
            patch.object(main, "GOOGLE_CLIENT_ID", "fake-client-id"),
            patch.object(main, "GOOGLE_CLIENT_SECRET", "fake-secret"),
            patch.object(
                main,
                "GOOGLE_REDIRECT_URI",
                "https://veleja.com.br/api/v1/auth/google/callback",
            ),
            patch.object(main.oauth, "create_client", return_value=fake_google),
        ):
            redir = self.client.get("/api/v1/auth/google", follow_redirects=False)
            self.assertEqual(redir.status_code, 302)
            self.assertIn("accounts.google.com", redir.headers["location"])
            self.assertIn(
                "https%3A%2F%2Fveleja.com.br%2Fapi%2Fv1%2Fauth%2Fgoogle%2Fcallback",
                redir.headers["location"],
            )

            cb_err = self.client.get("/api/v1/auth/google/callback", follow_redirects=False)
            self.assertEqual(cb_err.status_code, 302)
            self.assertIn("/login?erro=google_autenticacao", cb_err.headers["location"])

        # Inactive user should be rejected cleanly in google callback
        inactive_email = "inativo.qa@example.com"
        self.created_user_emails.append(inactive_email)
        with database.db_connection() as conn:
            with conn.cursor() as cur:
                cur.execute(
                    """
                    INSERT INTO usuarios (nome, email, google_id, perfil, ativo)
                    VALUES ('Inativo QA', %s, 'google-sub-inativo-qa', 'passageiro', FALSE)
                    """,
                    (inactive_email,),
                )

        fake_google_inactive = unittest.mock.MagicMock()
        fake_google_inactive.authorize_access_token = AsyncMock(
            return_value={
                "userinfo": {
                    "sub": "google-sub-inativo-qa",
                    "email": inactive_email,
                    "name": "Inativo QA",
                }
            }
        )
        with (
            patch.object(main, "GOOGLE_CLIENT_ID", "fake-client-id"),
            patch.object(main, "GOOGLE_CLIENT_SECRET", "fake-secret"),
            patch.object(main.oauth, "create_client", return_value=fake_google_inactive),
        ):
            cb_inactive = self.client.get(
                "/api/v1/auth/google/callback", follow_redirects=False
            )
            self.assertEqual(cb_inactive.status_code, 302)
            self.assertIn("/login?erro=usuario_inativo", cb_inactive.headers["location"])
            self.assertNotIn(auth.SESSION_COOKIE_NAME, cb_inactive.cookies)

    def test_saved_trips_and_rbac_and_validations(self) -> None:
        passenger_client = self._login_as("passageiro@veleja.com.br")

        # Trip 2 is not saved initially by user 3 in seed
        save_resp = passenger_client.post("/api/v1/minhas-viagens/2")
        self.assertEqual(save_resp.status_code, 201)
        try:
            saved_list = passenger_client.get("/api/v1/minhas-viagens")
            self.assertEqual(saved_list.status_code, 200)
            self.assertTrue(any(item["id"] == 2 for item in saved_list.json()))
        finally:
            del_resp = passenger_client.delete("/api/v1/minhas-viagens/2")
            self.assertEqual(del_resp.status_code, 200)

        # Passenger cannot access operator or admin routes
        self.assertEqual(passenger_client.get("/api/v1/operador/embarcacoes").status_code, 403)
        self.assertEqual(passenger_client.get("/api/v1/admin/pendentes").status_code, 403)

        # Operator validations + create + update + admin approval
        op_client = self._login_as("operador@veleja.com.br")
        bad_time = op_client.post(
            "/api/v1/operador/viagens",
            json={
                "embarcacao_id": 1,
                "rota_id": 1,
                "data_partida": "2026-12-10",
                "hora_partida": "99:99",
                "hora_chegada_estimada": "10:45",
                "preco_informativo": 25.0,
                "vagas_totais": 40,
            },
        )
        self.assertEqual(bad_time.status_code, 422)

        create_vessel = op_client.post(
            "/api/v1/operador/embarcacoes",
            data={
                "nome": "Barco Teste QA",
                "tipo": "Lancha rápida",
                "capacidade": "45",
                "nome_piloto": "Comandante QA",
                "descricao": "Teste automatizado",
            },
        )
        self.assertEqual(create_vessel.status_code, 201, create_vessel.text)
        vessel_id = create_vessel.json()["embarcacao"]["id"]
        self.created_vessel_ids.append(vessel_id)

        update_null_desc = op_client.put(
            f"/api/v1/operador/embarcacoes/{vessel_id}",
            json={"descricao": None},
        )
        self.assertEqual(update_null_desc.status_code, 200, update_null_desc.text)
        self.assertEqual(update_null_desc.json()["embarcacao"]["descricao"], "")

        admin_client = self._login_as("admin@veleja.com.br")
        approve = admin_client.post(f"/api/v1/admin/embarcacoes/{vessel_id}/aprovar")
        self.assertEqual(approve.status_code, 200, approve.text)
        self.assertEqual(approve.json()["embarcacao"]["status_aprovacao"], "aprovada")


if __name__ == "__main__":
    unittest.main()
