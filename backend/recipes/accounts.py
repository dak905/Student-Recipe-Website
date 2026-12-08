import json
from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.validators import validate_email
from django.db import IntegrityError
from django.http import JsonResponse
from django.views.decorators.http import require_POST, require_GET
from django.middleware.csrf import get_token
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth import update_session_auth_hash
from .models import SavedRecipe, RecentRecipe

@require_GET
def csrf_token(request):
    return JsonResponse({"csrfToken": get_token(request)})


# create a new user account
@require_POST
def register(request):
    try:
        data = json.loads(request.body)
        first_name = data["first_name"].strip()
        last_name = data["last_name"].strip()
        email = data["email"].strip().lower()
        password = data["password"]
    except (ValueError, KeyError, TypeError, AttributeError):
        return JsonResponse({"error": "Invalid account info"}, status=400)

    if not all([first_name, last_name, email, password]):
        return JsonResponse({"error": "Fill out all fields"}, status=400)

    if len(email) > 150 or len(first_name) > 150 or len(last_name) > 150:
        return JsonResponse({"error": "Account info too long"}, status=400)

    user = User(username=email, email=email,
                first_name=first_name, last_name=last_name)

    try:
        validate_email(email)
        validate_password(password, user)
    except ValidationError as e:
        return JsonResponse({"error": " ".join(e.messages)}, status=400)

    # check if the account already exists
    try:
        user.set_password(password)
        user.save()
    except IntegrityError:
        return JsonResponse({"error": "Account already exists"}, status=400)

    return JsonResponse({"message": "Account created!"}, status=201)
# log into existing account
@require_POST
def login_account(request):
    try:
        data = json.loads(request.body)
        email = data["email"].strip().lower()
        password = data["password"]
    except (ValueError, KeyError, TypeError, AttributeError):
        return JsonResponse({"error": "Invalid login info"}, status=400)

    user = authenticate(request, username=email, password=password)

    if user is None:
        return JsonResponse({"error": "Incorrect email or password"}, status=401)

    login(request,user)

    return JsonResponse({
        "message": "Logged in!",
        "first_name": user.first_name,
        "last_name": user.last_name,
        "email": user.email
    })


# log out of account
@require_POST
def logout_account(request):
    logout(request)
    return JsonResponse({"message": "Logged out!"})


# get current account info
@require_GET
def account_info(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    user = request.user

    return JsonResponse({
        "first_name": user.first_name,
        "last_name": user.last_name,
        "email": user.email
    })

# change the users email
@require_POST
def change_email(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    try:
        data = json.loads(request.body)
        email = data["email"].strip().lower()
        validate_email(email)
    except (ValueError, KeyError, TypeError, AttributeError, ValidationError):
        return JsonResponse({"error": "Invalid email"}, status=400)

    if len(email) > 150:
        return JsonResponse({"error": "Email too long"}, status=400)

    user = request.user

    if not user.check_password(data.get("password", "")):
        return JsonResponse({"error": "Incorrect password"}, status=400)

    user.email = email
    user.username = email

    try:
        user.save()
    except IntegrityError:
        return JsonResponse({"error": "Email already in use"}, status=400)

    return JsonResponse({"message": "Email changed!", "email": email})


# change the users password
@require_POST
def change_password(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    try:
        data = json.loads(request.body)
        old_password = data["old_password"]
        new_password = data["new_password"]
    except (ValueError, KeyError, TypeError):
        return JsonResponse({"error": "Invalid password info"}, status=400)

    user = request.user

    if not user.check_password(old_password):
        return JsonResponse({"error": "Incorrect current password"}, status=400)

    try:
        validate_password(new_password,user)
    except ValidationError as e:
        return JsonResponse({"error": " ".join(e.messages)}, status=400)

    user.set_password(new_password)
    user.save()

    # keeps the user logged in
    update_session_auth_hash(request,user)

    return JsonResponse({"message": "Password changed!"})


# delete the users account
@require_POST
def delete_account(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    try:
        data = json.loads(request.body)
        password = data["password"]
    except (ValueError, KeyError, TypeError):
        return JsonResponse({"error": "Password required"}, status=400)

    user = request.user

    if not user.check_password(password):
        return JsonResponse({"error": "Incorrect password"}, status=400)

    logout(request)
    user.delete()

    return JsonResponse({"message": "Account deleted!"})

# get the users saved and recent recipes
@require_GET
def get_user_recipes(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    saved = SavedRecipe.objects.filter(user=request.user).order_by("-id")
    recent = RecentRecipe.objects.filter(user=request.user).order_by("-viewed_at")[:6]

    return JsonResponse({
        "saved": [r.recipe_id for r in saved],
        "recent": [r.recipe_id for r in recent]
    })


# save or remove a recipe
@require_POST
def save_recipe(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    try:
        data = json.loads(request.body)
        recipe_id = data["recipe_id"]
        saved = data["saved"]

        if type(recipe_id) != int or recipe_id not in range(1,13):
            raise ValueError()

        if type(saved) != bool:
            raise ValueError()

    except (ValueError, KeyError, TypeError):
        return JsonResponse({"error": "Invalid recipe"}, status=400)

    if saved:
        SavedRecipe.objects.get_or_create(
            user=request.user, recipe_id=recipe_id
        )
    else:
        SavedRecipe.objects.filter(
            user=request.user, recipe_id=recipe_id
        ).delete()

    return get_user_recipe_data(request)


# record a recently viewed recipe
@require_POST
def view_recipe(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    try:
        data = json.loads(request.body)
        recipe_id = data["recipe_id"]

        if type(recipe_id) != int or recipe_id not in range(1,13):
            raise ValueError()

    except (ValueError, KeyError, TypeError):
        return JsonResponse({"error": "Invalid recipe"}, status=400)

    RecentRecipe.objects.update_or_create(
        user=request.user, recipe_id=recipe_id
    )

    return get_user_recipe_data(request)


# clear recently viewed recipes
@require_POST
def clear_recent(request):
    if not request.user.is_authenticated:
        return JsonResponse({"error": "Not logged in"}, status=401)

    RecentRecipe.objects.filter(user=request.user).delete()

    return get_user_recipe_data(request)


# return updated recipe lists
def get_user_recipe_data(request):
    saved = SavedRecipe.objects.filter(user=request.user).order_by("-id")
    recent = RecentRecipe.objects.filter(user=request.user).order_by("-viewed_at")[:6]

    return JsonResponse({
        "saved": [r.recipe_id for r in saved],
        "recent": [r.recipe_id for r in recent]
    })