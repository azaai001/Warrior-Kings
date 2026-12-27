// Plays the baked warrior animation with runtime skinning.

#pragma once

#include "CoreMinimal.h"
#include "Components/ActorComponent.h"
#include "WarriorKingsAnimComponent.generated.h"

class UProceduralMeshComponent;
class USceneComponent;

UCLASS()
class LYRAGAME_API UWarriorKingsAnimComponent : public UActorComponent
{
	GENERATED_BODY()

public:
	UWarriorKingsAnimComponent();

	bool LoadWarrior(USceneComponent* Parent, const FVector& RelativeLocation);
	void SetLocomotion(float Speed);
	void PlayAttack();
	void SetWarriorHidden(bool bHidden);
	void SetCeremonialHeld(bool bHeld);
	FVector GetHeadRelativeLocation() const { return HeadRelativeLocation; }
	bool IsLoaded() const { return bLoaded; }
	bool HasCeremonialEben() const { return EbenMesh != nullptr; }

	virtual void TickComponent(float DeltaTime, ELevelTick TickType, FActorComponentTickFunction* ThisTickFunction) override;

private:
	void ApplyPose();
	void ChooseClip();

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> BodyMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> SwordMesh;

	UPROPERTY()
	TObjectPtr<UProceduralMeshComponent> EbenMesh;

	FString CurrentClip = TEXT("Sword_Idle");
	float ClipTime = 0.0f;
	float Speed = 0.0f;
	bool bAttacking = false;
	bool bLoaded = false;
	bool bMaterialsApplied = false;
	bool bCeremonialHeld = false;
	bool bWarriorHidden = false;
	FVector HeadRelativeLocation = FVector(0.0f, 0.0f, 170.0f);

	TArray<FVector> BodyPositions;
	TArray<FVector> BodyNormals;
	TArray<FVector2D> BodyUVs;
	TArray<FLinearColor> BodyColors;
	TArray<FVector> SwordPositions;
	TArray<FVector> SwordNormals;
	TArray<FVector2D> SwordUVs;
	TArray<FLinearColor> SwordColors;
	TArray<FVector> EbenPositions;
	TArray<FVector> EbenNormals;
	TArray<FVector2D> EbenUVs;
	TArray<FLinearColor> EbenColors;

	void RefreshBladeVisibility();
};
