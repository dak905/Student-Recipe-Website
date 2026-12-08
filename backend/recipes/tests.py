import json

from django.test import Client, TestCase

from .models import Player


class PlayerApiTests(TestCase):
    collection_url = "/api/players/"

    def create_player(self, name="Alice", **extra_data):
        return self.client.post(
            self.collection_url,
            data=json.dumps({"name": name, **extra_data}),
            content_type="application/json",
        )

    def test_create_player_starts_with_zero_score(self):
        response = self.create_player(high_score=9000)

        self.assertEqual(response.status_code, 201)
        player = Player.objects.get()
        self.assertEqual(player.name, "Alice")
        self.assertEqual(player.high_score, 0)
        self.assertEqual(response.json()["high_score"], 0)

    def test_create_player_returns_existing_player_for_same_name(self):
        first_response = self.create_player()
        second_response = self.create_player()

        self.assertEqual(first_response.status_code, 201)
        self.assertEqual(second_response.status_code, 200)
        self.assertEqual(second_response.json()["id"], first_response.json()["id"])
        self.assertEqual(Player.objects.count(), 1)

    def test_create_player_treats_different_name_casing_as_distinct(self):
        first_response = self.create_player("Alice")
        second_response = self.create_player("alice")

        self.assertEqual(first_response.status_code, 201)
        self.assertEqual(second_response.status_code, 201)
        self.assertNotEqual(first_response.json()["id"], second_response.json()["id"])

    def test_create_player_rejects_empty_name(self):
        response = self.create_player("  ")

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Player.objects.count(), 0)

    def test_create_player_rejects_name_over_150_characters(self):
        response = self.create_player("a" * 151)

        self.assertEqual(response.status_code, 400)
        self.assertEqual(Player.objects.count(), 0)

    def test_create_player_does_not_require_csrf_token(self):
        client = Client(enforce_csrf_checks=True)
        response = client.post(
            self.collection_url,
            data=json.dumps({"name": "Alice"}),
            content_type="application/json",
        )

        self.assertEqual(response.status_code, 201)

    def test_update_player_keeps_only_the_highest_score(self):
        player = Player.objects.create(name="Alice", high_score=10)
        url = f"/api/players/{player.pk}/"

        response = self.client.patch(
            url,
            data=json.dumps({"high_score": 25}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["high_score"], 25)

        response = self.client.patch(
            url,
            data=json.dumps({"high_score": 20}),
            content_type="application/json",
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["high_score"], 25)
