from django.contrib import admin
from django.urls import path, include
from .views import api_test
from recipes.views import create_player, player_detail
from recipes import accounts

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/test/", api_test),
    path("api/players/", create_player),
    path("api/players/<int:player_id>/", player_detail),
    path("api/recipes/", include("recipes.urls")),

    # account urls
    path("api/csrf/", accounts.csrf_token),
    path("api/register/", accounts.register),
    path("api/login/", accounts.login_account),
    path("api/logout/", accounts.logout_account),
    path("api/account/", accounts.account_info),
    path("api/change-email/", accounts.change_email),
    path("api/change-password/", accounts.change_password),
    path("api/delete-account/", accounts.delete_account),
    # user recipe urls
    path("api/user-recipes/", accounts.get_user_recipes),
    path("api/save-recipe/", accounts.save_recipe),
    path("api/view-recipe/", accounts.view_recipe),
    path("api/clear-recent/", accounts.clear_recent),
]