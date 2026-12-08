from django.db import models
from django.contrib.auth.models import User


class Player(models.Model):
    name = models.CharField(max_length=150, unique=True)
    high_score = models.IntegerField(default=0)

    def __str__(self):
        return self.name

    def update_high_score(self, score):
        if score > self.high_score:
            self.high_score = score
            self.save(update_fields=["high_score"])

# stores saved recipes for each user
class SavedRecipe(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    recipe_id = models.PositiveIntegerField()

    class Meta:
        unique_together = ("user", "recipe_id")


# stores recently viewed recipes
class RecentRecipe(models.Model):
    user = models.ForeignKey(User, on_delete=models.CASCADE)
    recipe_id = models.PositiveIntegerField()
    viewed_at = models.DateTimeField(auto_now=True)

    class Meta:
        unique_together = ("user", "recipe_id")