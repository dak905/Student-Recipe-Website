import json

from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_http_methods, require_POST

from .models import Player


def hello_world(request):
    return JsonResponse({"message": "Hello World!"})


@csrf_exempt
@require_POST
def create_player(request):
    try:
        data = json.loads(request.body)
    except (json.JSONDecodeError, UnicodeDecodeError):
        return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

    if not isinstance(data, dict):
        return JsonResponse({"error": "Request body must be a JSON object."}, status=400)

    name = data.get("name")
    if not isinstance(name, str) or not name.strip():
        return JsonResponse({"error": "A non-empty name is required."}, status=400)

    name = name.strip()
    if len(name) > 150:
        return JsonResponse({"error": "Name must be 150 characters or fewer."}, status=400)

    player, created = Player.objects.get_or_create(name=name)
    return JsonResponse(
        {"id": player.pk, "name": player.name, "high_score": player.high_score},
        status=201 if created else 200,
    )


@csrf_exempt
@require_http_methods(["GET", "PATCH"])
def player_detail(request, player_id):
    try:
        player = Player.objects.get(pk=player_id)
    except Player.DoesNotExist:
        return JsonResponse({"error": "Player not found."}, status=404)

    if request.method == "PATCH":
        try:
            data = json.loads(request.body)
        except (json.JSONDecodeError, UnicodeDecodeError):
            return JsonResponse({"error": "Request body must be valid JSON."}, status=400)

        if not isinstance(data, dict):
            return JsonResponse({"error": "Request body must be a JSON object."}, status=400)

        score = data.get("high_score")
        if isinstance(score, bool) or not isinstance(score, int) or score < 0:
            return JsonResponse(
                {"error": "high_score must be a non-negative integer."},
                status=400,
            )

        player.update_high_score(score)

    return JsonResponse(
        {"id": player.pk, "name": player.name, "high_score": player.high_score}
    )
